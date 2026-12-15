#!/usr/bin/env python3
"""Record docs/demo.gif, the animation of the README.

The page is driven frame by frame in headless Chrome (DevTools protocol over
a pipe, so nothing to install beyond Chrome and ffmpeg): every frame moves a
drawn pointer, scrolls or types a little, waits for the page to paint and
takes a screenshot. The frames are then encoded at a fixed rate, so the
animation is smooth whatever the speed of the machine.

    python3 -m http.server 8793          # in the repository, in another shell
    python3 docs/record-demo.py          # writes docs/demo.gif

Options: --url (default http://localhost:8793/), --out, --fps, --keep (keep
the frames in a folder of the system temp dir and print it).
"""
import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile

W, H, DPR = 1440, 900, 2      # viewport in CSS px (a common laptop), pixel ratio of the shots
OUT_W = 1152                  # width of the GIF (0.8 of the viewport)

CHROME = next((c for c in ('google-chrome', 'chromium', 'chromium-browser', 'chrome')
               if shutil.which(c)), None)


class Browser:
    """Headless Chrome on --remote-debugging-pipe (fd 3 in, fd 4 out)."""

    def __init__(self, profile):
        to_r, to_w = os.pipe()
        from_r, from_w = os.pipe()

        def fds():
            os.dup2(to_r, 3)
            os.dup2(from_w, 4)

        self.proc = subprocess.Popen(
            [CHROME, '--headless=new', '--remote-debugging-pipe', '--no-first-run',
             '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
             f'--user-data-dir={profile}', f'--window-size={W},{H}', 'about:blank'],
            pass_fds=(3, 4), preexec_fn=fds,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.close(to_r)
        os.close(from_w)
        self.w = os.fdopen(to_w, 'wb', buffering=0)
        self.r = os.fdopen(from_r, 'rb', buffering=0)
        self.buf = b''
        self.n = 0
        self.session = None

    def _read(self):
        while b'\0' not in self.buf:
            chunk = self.r.read(1 << 20)
            if not chunk:
                raise RuntimeError('Chrome closed the pipe')
            self.buf += chunk
        msg, self.buf = self.buf.split(b'\0', 1)
        return json.loads(msg)

    def send(self, method, params=None, top=False):
        self.n += 1
        msg = {'id': self.n, 'method': method, 'params': params or {}}
        if self.session and not top:
            msg['sessionId'] = self.session
        self.w.write(json.dumps(msg).encode() + b'\0')
        while True:
            m = self._read()
            if m.get('id') == self.n:
                if 'error' in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m.get('result', {})

    def js(self, expr):
        r = self.send('Runtime.evaluate', {'expression': expr, 'awaitPromise': True,
                                           'returnByValue': True})
        if 'exceptionDetails' in r:
            raise RuntimeError(f'{expr[:60]}: {r["exceptionDetails"]}')
        return r['result'].get('value')

    def close(self):
        try:
            self.send('Browser.close', top=True)
        except Exception:
            pass
        self.proc.wait(timeout=10)


POINTER = r"""
(() => {
  const s = document.createElement('style');
  s.textContent = `
    #demo-ptr { position: fixed; left: 0; top: 0; width: 22px; height: 22px; z-index: 2147483647;
      pointer-events: none; filter: drop-shadow(0 1px 1.5px rgba(0,0,0,.35)); }
    #demo-ring { position: fixed; left: 0; top: 0; width: 34px; height: 34px; margin: -17px 0 0 -17px;
      border-radius: 50%; background: rgba(29,85,146,.28); border: 2px solid rgba(29,85,146,.55);
      z-index: 2147483646; pointer-events: none; opacity: 0; }
    * { caret-color: transparent !important; }`;
  document.head.appendChild(s);
  const ring = document.createElement('div'); ring.id = 'demo-ring';
  const p = document.createElement('div'); p.id = 'demo-ptr';
  p.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2 L3 18 L7.2 14.2 L10 20.5 L12.8 19.3 L10.1 13.1 L15.8 13.1 Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  document.body.append(ring, p);
  window.__ptr = (x, y) => { p.style.transform = `translate(${x - 3}px, ${y - 2}px)`; };
  window.__ring = (x, y, k) => {
    ring.style.left = x + 'px'; ring.style.top = y + 'px';
    ring.style.opacity = k <= 0 || k >= 1 ? 0 : String(1 - k);
    ring.style.transform = `scale(${0.4 + 0.9 * k})`;
  };
})()
"""

PAINT = 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'


def ease(t):
    """Cubic ease in and out."""
    return 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


class Director:
    def __init__(self, b, folder, fps):
        self.b, self.dir, self.fps = b, folder, fps
        self.k = 0
        self.x, self.y = W * 0.62, H * 0.62

    # ---------------------------------------------------------------- frames
    def frame(self):
        self.b.js(PAINT)
        png = self.b.send('Page.captureScreenshot', {'format': 'png'})['data']
        with open(os.path.join(self.dir, f'f{self.k:05d}.png'), 'wb') as f:
            f.write(base64.b64decode(png))
        self.k += 1

    def n(self, sec):
        return max(1, round(sec * self.fps))

    def hold(self, sec):
        for _ in range(self.n(sec)):
            self.frame()

    # ---------------------------------------------------------------- pointer
    def _mouse(self, kind, **kw):
        self.b.send('Input.dispatchMouseEvent', {'type': kind, 'x': self.x, 'y': self.y, **kw})

    def place(self, x, y):
        self.x, self.y = x, y
        self.b.js(f'__ptr({x:.1f}, {y:.1f})')
        self._mouse('mouseMoved')

    def move(self, x, y, sec=0.7, arc=0.12):
        """Eased move along a slight arc, as a hand would."""
        x0, y0 = self.x, self.y
        dx, dy = x - x0, y - y0
        steps = self.n(sec)
        for i in range(1, steps + 1):
            t = ease(i / steps)
            bow = arc * 4 * t * (1 - t)
            self.place(x0 + dx * t - dy * bow, y0 + dy * t + dx * bow)
            self.frame()

    def sweep(self, pts, sec):
        """Glide through several points (chart readouts) at an even pace."""
        steps = self.n(sec)
        segs = len(pts) - 1
        for i in range(1, steps + 1):
            t = ease(i / steps) * segs
            j = min(int(t), segs - 1)
            u = t - j
            (xa, ya), (xb, yb) = pts[j], pts[j + 1]
            self.place(xa + (xb - xa) * u, ya + (yb - ya) * u)
            self.frame()

    def click(self):
        self._mouse('mousePressed', button='left', clickCount=1)
        self._mouse('mouseReleased', button='left', clickCount=1)
        steps = self.n(0.36)
        for i in range(1, steps + 1):
            self.b.js(f'__ring({self.x:.1f}, {self.y:.1f}, {i / steps:.3f})')
            self.frame()
        self.b.js('__ring(0, 0, 0)')

    # ---------------------------------------------------------------- page
    def rect(self, sel):
        return self.b.js(f"""(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect();
            return [r.left, r.top, r.width, r.height]; }})()""")

    def centre(self, sel, fx=0.5, fy=0.5):
        x, y, w, h = self.rect(sel)
        return x + w * fx, y + h * fy

    def scroll(self, to, sec=0.9):
        y0 = self.b.js('scrollY')
        to = max(0, min(to, self.b.js('document.documentElement.scrollHeight - innerHeight')))
        steps = self.n(sec)
        for i in range(1, steps + 1):
            self.b.js(f'scrollTo(0, {y0 + (to - y0) * ease(i / steps):.1f})')
            self._mouse('mouseMoved')
            self.frame()

    def scroll_into(self, sel, top=90, sec=0.9):
        y = self.b.js('scrollY') + self.rect(sel)[1] - top
        self.scroll(y, sec)

    def type(self, text, per_char=0.13):
        for ch in text:
            self.b.send('Input.insertText', {'text': ch})
            self.hold(per_char)

    def wait_for(self, cond, timeout=8000):
        self.b.js(f"""new Promise((ok, no) => {{ const t0 = performance.now();
            (function tick() {{ if ({cond}) ok(true); else if (performance.now() - t0 > {timeout}) no({json.dumps('timeout: ' + cond)});
              else setTimeout(tick, 30); }})(); }})""")


def chart_points(d, fracs, fy):
    """Points across the plot area of the chart, at the height fy of it."""
    x, y, w, h = d.rect('#chart .hover-area')
    return [(x + w * f, y + h * fy) for f in fracs]


def story(d):
    b = d.b
    b.js(POINTER)
    d.place(W * 0.62, H * 0.62)

    # 1. the page as it opens: the paper, the questions, a first result
    d.hold(1.4)

    # 2. read the chart: hover time against battery capacity
    d.scroll_into('#results', top=24, sec=0.65)
    pts = chart_points(d, [0.08, 0.16, 0.30, 0.55, 0.85], 0.5)
    d.move(*pts[0], sec=0.8)
    d.sweep(pts, 2.6)
    d.hold(0.4)

    # 3. keep it as a reference, then bigger propellers: results update as you type
    d.move(*d.centre('#keepref'), sec=0.8)
    d.click()
    d.hold(0.5)
    d.move(*d.centre('#D', 0.45), sec=0.9)
    d.click()
    b.js("document.getElementById('D').select()")
    d.hold(0.25)
    d.type('12')
    d.hold(0.5)
    d.wait_for("document.getElementById('refnote') && !document.getElementById('refnote').hidden")
    pts = chart_points(d, [0.25, 0.45, 0.65, 0.85], 0.35)
    d.move(*pts[0], sec=0.9)
    d.sweep(pts, 2.0)
    d.hold(0.6)

    # 4. the propellers of the paper on this frame, and where the power goes
    d.scroll_into('#tabs', top=200, sec=0.65)
    d.move(*d.centre('#tab-props'), sec=0.7)
    d.click()
    d.hold(1.6)
    d.move(*d.centre('#tab-breakdown'), sec=0.6)
    d.click()
    d.hold(0.5)
    segs = b.js("""(() => [...document.querySelectorAll('#breakdown .seg')].slice(0, 8)
        .map((s) => { const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; })
        .filter((p) => p[2] > 14))()""")
    if segs:
        d.move(*segs[0][:2], sec=0.7)
        d.hold(0.6)
        for s in segs[1:4]:
            d.move(*s[:2], sec=0.45, arc=0)
            d.hold(0.55)
    d.hold(0.4)

    # 5. the battery of the longest hover
    d.scroll(0, sec=0.65)
    d.move(*d.centre('.qopt:has(input[value="4"])'), sec=0.9)
    d.click()
    d.wait_for("document.querySelectorAll('#keys > *').length > 0")
    d.hold(0.8)
    d.scroll_into('#results', top=16, sec=0.65)
    pts = chart_points(d, [0.10, 0.25, 0.45, 0.70, 0.90], 0.35)
    d.move(*pts[0], sec=0.8)
    d.sweep(pts, 2.4)
    d.hold(1.2)


def encode(folder, out, fps, fade):
    """Fade back to the first frame, so the loop closes, then a GIF with one palette."""
    names = sorted(f for f in os.listdir(folder) if f.endswith('.png'))
    first, last = (os.path.join(folder, names[i]) for i in (0, -1))
    k = len(names)
    for i in range(1, fade + 1):
        a = round(100 * i / (fade + 1))
        subprocess.run(['composite', '-blend', str(a), first, last,
                        os.path.join(folder, f'f{k:05d}.png')], check=True)
        k += 1
    for _ in range(round(0.3 * fps)):
        shutil.copy(first, os.path.join(folder, f'f{k:05d}.png'))
        k += 1
    vf = (f'scale={OUT_W}:-1:flags=lanczos,split[a][b];'
          '[a]palettegen=max_colors=64:stats_mode=full[p];'
          '[b][p]paletteuse=dither=none:diff_mode=rectangle')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps),
                    '-i', os.path.join(folder, 'f%05d.png'), '-vf', vf, '-loop', '0', out], check=True)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--url', default='http://localhost:8793/')
    ap.add_argument('--out', default=os.path.join(here, 'demo.gif'))
    ap.add_argument('--fps', type=int, default=20)
    ap.add_argument('--keep', action='store_true')
    a = ap.parse_args()
    if not CHROME or not shutil.which('ffmpeg') or not shutil.which('composite'):
        sys.exit('needs Chrome (or Chromium), ffmpeg and ImageMagick')

    work = tempfile.mkdtemp(prefix='ems-demo-')
    frames = os.path.join(work, 'frames')
    os.mkdir(frames)
    b = Browser(os.path.join(work, 'profile'))
    try:
        target = b.send('Target.createTarget', {'url': 'about:blank'}, top=True)['targetId']
        b.session = b.send('Target.attachToTarget', {'targetId': target, 'flatten': True},
                           top=True)['sessionId']
        b.send('Page.enable')
        b.send('Emulation.setDeviceMetricsOverride',
               {'width': W, 'height': H, 'deviceScaleFactor': DPR, 'mobile': False})
        b.send('Emulation.setEmulatedMedia', {'features': [
            {'name': 'prefers-color-scheme', 'value': 'light'},
            {'name': 'prefers-reduced-motion', 'value': 'no-preference'}]})
        b.send('Page.navigate', {'url': a.url})
        d = Director(b, frames, a.fps)
        b.js(PAINT)
        d.wait_for("document.readyState === 'complete' && document.fonts.status === 'loaded' "
                   "&& document.querySelectorAll('#keys > *').length > 0")
        story(d)
    finally:
        b.close()
    encode(frames, a.out, a.fps, fade=round(0.36 * a.fps))
    print(f'{a.out}: {d.k} frames, {os.path.getsize(a.out) / 1e6:.2f} MB')
    if a.keep:
        print('frames in', frames)
    else:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
