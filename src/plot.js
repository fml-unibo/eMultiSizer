/*
 * plot.js - minimal SVG line chart for eMultiSizer (no dependencies).
 *   hsplot(svg, {
 *     series:  [{x, y, axis: 'left'|'right', label, color: index, dash: true, nohover: true,
 *                extra: [{v, name, unit}] (more quantities along the curve, shown in the tooltip)}],
 *     markers: [{x, y, shape: 'circle'|'square'|'dot', axis, label, color: index, ref: true (of the reference: dashed callout, drawn after the others),
 *                note: 'text' (draws a labelled callout), nolegend: true}],
 *       (markers with the same label share one legend entry)
 *     hlines:  [{y, label}], vlines: [{x, label}],
 *     xlabel, ylabel, y2label, title, xlim: [lo, hi], aspect (height/width),
 *     yfit: true (the left axis fits the data instead of starting at zero)
 *   })
 * The chart is drawn at the pixel size of its container (text is never scaled),
 * margins and legend rows are measured from the text, and it is redrawn when
 * the container changes width. Moving the pointer over the plot shows the
 * values of the curves (or of the nearest marker) in a tooltip.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)'];
  const colorOf = (o, i, axis) => (typeof o.color === 'string' ? o.color
    : COLORS[(o.color !== undefined ? o.color : axis === 'right' ? 1 : i) % COLORS.length]);

  function el(name, attrs, parent, text) {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /** "nice" ticks covering [lo, hi] */
  function ticks(lo, hi, n) {
    if (!(hi > lo)) { hi = lo + 1; lo = lo - 1; }
    const raw = (hi - lo) / n;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw);
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    const t = [];
    for (let v = a; v <= b + step * 1e-9; v += step) t.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return t;
  }
  const fmtTick = (v) => String(+v.toPrecision(6));

  function range(vals, include) {
    const f = vals.filter(Number.isFinite).concat(include || []);
    if (!f.length) return [0, 1];
    return [Math.min(...f), Math.max(...f)];
  }

  /** width of a text in the svg, with its css class (estimated if not rendered) */
  function measure(svg, text, cls) {
    const t = el('text', { class: cls, x: 0, y: -100 }, svg, text);
    let w = 0;
    try { w = t.getComputedTextLength(); } catch (e) { /* not rendered */ }
    svg.removeChild(t);
    return w > 0 ? w : 7 * String(text).length;
  }

  const observed = new WeakMap();

  function hsplot(svg, o) {
    clear(svg);
    svg.style.display = '';
    svg.__hs = o;
    const box = svg.parentNode;
    const Wd = Math.max(300, Math.round((box && box.clientWidth) || o.width || 720));
    const narrow = Wd < 520;
    const Ht = Math.round(narrow ? Math.max(300, Wd * 0.9) : Math.min(560, Math.max(320, Wd * (o.aspect || 0.56))));
    svg.setAttribute('viewBox', `0 0 ${Wd} ${Ht}`);
    svg.setAttribute('width', Wd);
    svg.setAttribute('height', Ht);
    if (window.ResizeObserver && box && !observed.has(svg)) {
      let lastW = Wd;
      const ro = new ResizeObserver(() => {
        const w = Math.round(box.clientWidth);
        if (svg.__hs && w > 0 && Math.abs(w - lastW) > 4) { lastW = w; hsplot(svg, svg.__hs); }
      });
      ro.observe(box);
      observed.set(svg, ro);
    }

    const keep = (s) => s.x.map((x, i) => [x, s.y[i]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    const series = (o.series || []).map((s) => Object.assign({}, s, { pts: keep(s),
      extra: (s.extra || []).map((e) => Object.assign({}, e, { pts: keep({ x: s.x, y: e.v }) })) }));
    const onAxis = (ax) => series.filter((s) => (s.axis || 'left') === ax);
    const mk = (o.markers || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
      // a marker of the reference that falls on the current one says nothing more
      .filter((p, _, all) => !p.ref || !all.some((q) => !q.ref && p.label === q.label + ', reference' &&
        Math.abs(p.x - q.x) <= 1e-6 * Math.max(1, Math.abs(q.x)) && Math.abs(p.y - q.y) <= 1e-6 * Math.max(1, Math.abs(q.y))));

    // scales
    let [x0, x1] = o.xlim || range(series.flatMap((s) => s.pts.map((p) => p[0])));
    const yl = range(onAxis('left').flatMap((s) => s.pts.map((p) => p[1])),
      (o.hlines || []).map((h) => h.y).concat(mk.filter((p) => (p.axis || 'left') === 'left').map((p) => p.y)));
    const nx = narrow ? 4 : 7, ny = narrow ? 5 : 6;
    const xt = ticks(x0, x1, nx);
    if (!o.xlim) { x0 = xt[0]; x1 = xt[xt.length - 1]; }
    const ytl = ticks(o.yfit ? yl[0] : Math.min(0, yl[0]), yl[1], ny);
    const Y = { left: [ytl[0], ytl[ytl.length - 1]] };
    let ytr = null;
    if (o.y2label) {
      const yr = range(onAxis('right').flatMap((s) => s.pts.map((p) => p[1])),
        [0].concat(mk.filter((p) => p.axis === 'right').map((p) => p.y)));
      ytr = ticks(yr[0], yr[1], ny);
      Y.right = [ytr[0], ytr[ytr.length - 1]];
    }

    // legend items, laid out in rows that fit the width
    const items = [];
    const seen = new Set();
    series.forEach((s, i) => { if (s.label) items.push({ kind: s.dash ? 'dash' : 'line', color: colorOf(s, i, s.axis), label: s.label }); });
    mk.forEach((p) => {
      if (!p.label || p.nolegend || p.ref || seen.has(p.label)) return;
      seen.add(p.label);
      items.push({ kind: p.shape || 'circle', color: colorOf(p, 0, p.axis), label: p.label });
    });
    const SW = 24, GAP = 22, ROW = 20;
    const rows = [[]];
    let rowW = 0;
    items.forEach((it) => {
      it.w = SW + 6 + measure(svg, it.label, 'legend-text');
      if (rowW && rowW + GAP + it.w > Wd - 16) { rows.push([]); rowW = 0; }
      rows[rows.length - 1].push(it);
      rowW += (rowW ? GAP : 0) + it.w;
    });
    const nrows = items.length ? rows.length : 0;

    // margins from the text that sits in them
    const tw = (arr, cls) => Math.max(0, ...arr.map((v) => measure(svg, fmtTick(v), cls)));
    const titleH = o.title ? 26 : 0;
    const m = {
      l: 14 + (o.ylabel ? 22 : 0) + tw(ytl, 'tick'),
      r: ytr ? 14 + 22 + tw(ytr, 'tick') : 18,
      t: 8 + titleH + nrows * ROW + 10,
      b: 26 + (o.xlabel ? 24 : 0),
    };
    const pw = Wd - m.l - m.r, ph = Ht - m.t - m.b;
    const sx = (x) => m.l + (x - x0) / (x1 - x0) * pw;
    const sy = (y, ax) => {
      const [a, b] = Y[ax || 'left'];
      return m.t + ph - (y - a) / (b - a) * ph;
    };

    // title and legend
    if (o.title) el('text', { x: 4, y: 18, class: 'title' }, svg, o.title);
    if (items.length) {
      const lg = el('g', { class: 'legend' }, svg);
      rows.forEach((row, r) => {
        const y = 8 + titleH + r * ROW + 12;
        let x = 4;
        row.forEach((it) => {
          const cy = y - 4;
          if (it.kind === 'line' || it.kind === 'dash') el('line', { x1: x, x2: x + SW, y1: cy, y2: cy, stroke: it.color, class: 'curve' + (it.kind === 'dash' ? ' dash' : '') }, lg);
          else if (it.kind === 'dot') el('circle', { cx: x + SW / 2, cy, r: 4.5, class: 'marker dot', style: 'fill:' + it.color, stroke: it.color }, lg);
          else if (it.kind === 'square') el('rect', { x: x + SW / 2 - 5, y: cy - 5, width: 10, height: 10, class: 'marker', stroke: it.color }, lg);
          else el('circle', { cx: x + SW / 2, cy, r: 5.5, class: 'marker', stroke: it.color }, lg);
          el('text', { x: x + SW + 6, y, class: 'legend-text' }, lg, it.label);
          x += it.w + GAP;
        });
      });
    }

    // grid and axes
    const g = el('g', { class: 'grid' }, svg);
    xt.filter((v) => v >= x0 - 1e-12 && v <= x1 + 1e-12).forEach((v) => {
      el('line', { x1: sx(v), x2: sx(v), y1: m.t, y2: m.t + ph }, g);
      el('text', { x: sx(v), y: m.t + ph + 19, class: 'tick', 'text-anchor': 'middle' }, svg, fmtTick(v));
    });
    ytl.forEach((v) => {
      el('line', { x1: m.l, x2: m.l + pw, y1: sy(v), y2: sy(v) }, g);
      el('text', { x: m.l - 8, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, svg, fmtTick(v));
    });
    if (ytr) {
      ytr.forEach((v) => el('text', { x: m.l + pw + 8, y: sy(v, 'right') + 4, class: 'tick right' }, svg, fmtTick(v)));
    }
    el('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'frame' }, svg);
    if (o.xlabel) el('text', { x: m.l + pw / 2, y: Ht - 8, class: 'label', 'text-anchor': 'middle' }, svg, o.xlabel);
    if (o.ylabel) {
      el('text', { x: 14, y: m.t + ph / 2, class: 'label' + (ytr ? ' c1' : ''), 'text-anchor': 'middle',
        transform: `rotate(-90 14 ${m.t + ph / 2})` }, svg, o.ylabel);
    }
    if (o.y2label) {
      el('text', { x: Wd - 12, y: m.t + ph / 2, class: 'label c2', 'text-anchor': 'middle',
        transform: `rotate(90 ${Wd - 12} ${m.t + ph / 2})` }, svg, o.y2label);
    }

    const clipId = 'clip' + Math.random().toString(36).slice(2);
    const cp = el('clipPath', { id: clipId }, el('defs', {}, svg));
    el('rect', { x: m.l, y: m.t, width: pw, height: ph }, cp);
    const plot = el('g', { 'clip-path': `url(#${clipId})` }, svg);

    // reference lines
    (o.hlines || []).forEach((h) => {
      el('line', { x1: m.l, x2: m.l + pw, y1: sy(h.y), y2: sy(h.y), class: 'ref' }, plot);
      if (h.label) el('text', { x: m.l + pw - 6, y: sy(h.y) - 6, class: 'reflabel', 'text-anchor': 'end' }, plot, h.label);
    });
    (o.vlines || []).forEach((v) => {
      if (!(v.x >= x0 && v.x <= x1)) return;
      el('line', { x1: sx(v.x), x2: sx(v.x), y1: m.t, y2: m.t + ph, class: 'ref dotted' }, plot);
      const left = sx(v.x) > m.l + 0.75 * pw;
      if (v.label) el('text', { x: sx(v.x) + (left ? -5 : 5), y: m.t + ph - 8, class: 'reflabel',
        'text-anchor': left ? 'end' : 'start' }, plot, v.label);
    });

    // curves
    series.forEach((s, i) => {
      if (!s.pts.length) return;
      const d = s.pts.map(([x, y], k) => (k ? 'L' : 'M') + sx(x).toFixed(2) + ' ' + sy(y, s.axis).toFixed(2)).join('');
      el('path', { d, class: 'curve' + (s.dash ? ' dash' : ''), stroke: colorOf(s, i, s.axis) }, plot);
    });

    // markers, with dotted guides and callouts for the highlighted results
    const guides = el('g', { class: 'guides' }, plot);
    const callouts = [];
    mk.forEach((p) => {
      const cx = sx(p.x), cy = sy(p.y, p.axis);
      const color = colorOf(p, 0, p.axis);
      if (p.note) {
        el('line', { x1: cx, x2: cx, y1: cy, y2: m.t + ph, class: 'guide', stroke: color }, guides);
        el('line', { x1: p.axis === 'right' ? m.l + pw : m.l, x2: cx, y1: cy, y2: cy, class: 'guide', stroke: color }, guides);
      }
      let e;
      const big = p.note && !p.ref ? 1.25 : 1;
      if (p.shape === 'square') e = el('rect', { x: cx - 5.5 * big, y: cy - 5.5 * big, width: 11 * big, height: 11 * big, class: 'marker', stroke: color }, svg);
      else if (p.shape === 'dot') e = el('circle', { cx, cy, r: 5 * big, class: 'marker dot', style: 'fill:' + color, stroke: color }, svg);
      else e = el('circle', { cx, cy, r: 6 * big, class: 'marker', stroke: color }, svg);
      if (p.ref) e.classList.add('past');
      else if (p.note) e.classList.add('key');
      if (p.note && !narrow) callouts.push({ p, cx, cy, color });  // on phones the cards and the tooltip carry the values
    });
    // callouts: each box goes where it covers the least (other boxes, markers, curves, guides) and stays near its
    // marker, with a leader line when it had to move away; the current results are placed first
    const placed = [];
    const ink = [];   // sampled points of the curves, in pixels, with their weight
    series.forEach((s) => {
      const P = s.pts.map(([x, y]) => [sx(x), sy(y, s.axis)]);
      for (let k = 1; k < P.length; k++) {
        const [ax, ay] = P[k - 1], [bx, by] = P[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
        for (let j = 0; j < n; j++) ink.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n, s.dash ? 4 : 6]);
      }
    });
    const dots = mk.map((q) => [sx(q.x), sy(q.y, q.axis)]);
    const guideLines = mk.filter((q) => q.note).map((q) => [sx(q.x), sy(q.y, q.axis), q.axis]);
    const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const inside = (b) => b.x >= m.l + 2 && b.x + b.w <= m.l + pw - 2 && b.y >= m.t + 2 && b.y + b.h <= m.t + ph - 2;
    const gapOf = (b, cx, cy) => Math.hypot(Math.max(b.x - cx, 0, cx - b.x - b.w), Math.max(b.y - cy, 0, cy - b.y - b.h));
    function cost(b, cx, cy) {
      let c = 1.2 * gapOf(b, cx, cy) + (b.y + b.h / 2 > cy ? 4 : 0);   // near the marker, above it if it can
      placed.forEach((o2) => { c += 60 * ovl(b, { x: o2.x - 6, y: o2.y - 6, w: o2.w + 12, h: o2.h + 12 }); });
      dots.forEach(([qx, qy]) => { if (qx > b.x - 9 && qx < b.x + b.w + 9 && qy > b.y - 9 && qy < b.y + b.h + 9) c += 4000; });
      ink.forEach(([qx, qy, wt]) => { if (qx > b.x - 3 && qx < b.x + b.w + 3 && qy > b.y - 3 && qy < b.y + b.h + 3) c += wt; });
      guideLines.forEach(([gx, gy, ax]) => {
        if (gx > b.x && gx < b.x + b.w && b.y + b.h > gy) c += 40;                                  // the vertical one
        const toR = ax === 'right';
        if (gy > b.y && gy < b.y + b.h && (toR ? b.x + b.w > gx : b.x < gx)) c += 40;              // the horizontal one
      });
      return c;
    }
    const leaders = el('g', { class: 'leaders' }, svg);
    callouts.sort((a, b) => !!a.p.ref - !!b.p.ref);
    callouts.forEach(({ p, cx, cy, color }) => {
      const w = Math.max(measure(svg, p.label || '', 'note-title'), measure(svg, p.note, 'note-text')) + 18, h = 40;
      let best = null, bc = Infinity;
      for (let a = 0; a < 16; a++) {
        const ux = Math.cos(a * Math.PI / 8), uy = -Math.sin(a * Math.PI / 8);
        [12, 24, 40, 60, 85, 115, 150, 190].forEach((g) => {
          const b = { x: cx + ux * (g + w / 2) - w / 2, y: cy + uy * (g + h / 2) - h / 2, w, h };
          if (!inside(b)) return;
          const c = cost(b, cx, cy);
          if (c < bc) { bc = c; best = b; }
        });
      }
      const box = best || { x: Math.min(Math.max(cx + 12, m.l + 2), m.l + pw - w - 2), y: Math.max(cy - 12 - h, m.t + 2), w, h };
      placed.push(box);
      if (gapOf(box, cx, cy) > 18) {   // a leader from the marker to the nearest point of the box
        const nx = Math.min(Math.max(cx, box.x), box.x + box.w), ny = Math.min(Math.max(cy, box.y), box.y + box.h);
        const L = Math.hypot(nx - cx, ny - cy);
        el('line', { x1: cx + (nx - cx) * 9 / L, y1: cy + (ny - cy) * 9 / L, x2: nx, y2: ny, class: 'leader', stroke: color }, leaders);
      }
      const g2 = el('g', { class: 'callout' + (p.ref ? ' past' : '') }, svg);
      el('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 7, class: 'note-box', stroke: color }, g2);
      el('text', { x: box.x + 9, y: box.y + 16, class: 'note-title', style: 'fill:' + color }, g2, p.label || '');
      el('text', { x: box.x + 9, y: box.y + 32, class: 'note-text' }, g2, p.note);
    });

    if (o.hover !== false) hover(svg, o, { m, pw, ph, x0, x1, sx, sy, series, mk });
  }

  // ------------------------------------------------------------ pointer readout
  const parseLabel = (s) => {
    const r = /^(.*?)\s*\[([^\]]*)\]/.exec(s || '');
    return r ? { name: r[1], unit: r[2] === '-' ? '' : r[2] } : { name: s || '', unit: '' };
  };
  const fmtVal = (v) => {
    const a = Math.abs(v);
    return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : String(+v.toPrecision(3));
  };
  const escT = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /** y of the polyline pts (ascending x) at x, or null outside it */
  function interp(pts, x) {
    if (!pts.length || x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (pts[k][0] <= x) lo = k; else hi = k; }
    const [xa, ya] = pts[lo], [xb, yb] = pts[hi];
    return xb === xa ? ya : ya + (yb - ya) * (x - xa) / (xb - xa);
  }

  function hover(svg, o, G) {
    const { m, pw, ph, x0, x1, sx, sy, series, mk } = G;
    const box = svg.parentNode;
    let tip = box.querySelector('.chart-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; tip.hidden = true; box.appendChild(tip); }
    const X = parseLabel(o.xlabel), YL = parseLabel(o.ylabel), YR = parseLabel(o.y2label);
    const asc = series.filter((s) => !s.nohover && s.pts.length > 1 && s.pts.every((p, k) => !k || p[0] >= s.pts[k - 1][0]));
    const layer = el('g', { class: 'hover', visibility: 'hidden' }, svg);
    const vline = el('line', { y1: m.t, y2: m.t + ph, class: 'hover-line' }, layer);
    const dots = asc.map((s) => el('circle', { r: 4.5, class: 'hover-dot', stroke: colorOf(s, series.indexOf(s), s.axis) }, layer));
    const area = el('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'hover-area' }, svg);

    function show(e) {
      const rc = svg.getBoundingClientRect();
      const k = svg.viewBox.baseVal.width / rc.width;
      const px = (e.clientX - rc.left) * k, py = (e.clientY - rc.top) * k;
      let html;
      let xv = x0 + (px - m.l) / pw * (x1 - x0);
      // nearest marker within reach
      let best = null, bd = 14 * k;
      mk.forEach((p) => {
        const d = Math.hypot(sx(p.x) - px, sy(p.y, p.axis) - py);
        if (d < bd) { bd = d; best = p; }
      });
      if (best) {
        xv = best.x;
        const Y = best.axis === 'right' ? YR : YL;
        html = `<b>${escT(best.label || '')}</b><br>` + escT(best.note ||
          `${fmtVal(best.y)} ${Y.unit} at ${fmtVal(best.x)} ${X.unit}`);
      } else {
        const rows = [];
        asc.forEach((s, i) => {
          const y = interp(s.pts, xv);
          if (y === null) return;
          const Y = s.axis === 'right' ? YR : YL;
          const c = colorOf(s, series.indexOf(s), s.axis);
          rows.push(`<span class="sw${s.dash ? ' dash' : ''}" style="--c:${c}"></span>${escT(s.label || Y.name)} <b>${fmtVal(y)}</b> ${escT(Y.unit)}`);
          s.extra.forEach((e) => {
            const z = interp(e.pts, xv);
            if (z !== null) rows.push(`<span class="tx">${escT(e.name)} <b>${fmtVal(z)}</b> ${escT(e.unit)}</span>`);
          });
        });
        if (!rows.length) { hide(); return; }
        html = `<span class="tx">${escT(X.name)} ${fmtVal(xv)} ${escT(X.unit)}</span><br>` + rows.join('<br>');
      }
      vline.setAttribute('x1', sx(xv)); vline.setAttribute('x2', sx(xv));
      asc.forEach((s, i) => {
        const y = interp(s.pts, xv);
        dots[i].setAttribute('visibility', y === null || best ? 'hidden' : 'visible');
        if (y !== null) { dots[i].setAttribute('cx', sx(xv)); dots[i].setAttribute('cy', sy(y, s.axis)); }
      });
      layer.setAttribute('visibility', 'visible');
      tip.innerHTML = html;
      tip.hidden = false;
      const br = box.getBoundingClientRect();
      let left = e.clientX - br.left + 16, top = e.clientY - br.top + 16;
      if (left + tip.offsetWidth > br.width - 4) left = e.clientX - br.left - tip.offsetWidth - 16;
      if (top + tip.offsetHeight > br.height - 4) top = e.clientY - br.top - tip.offsetHeight - 16;
      tip.style.left = Math.max(0, left) + 'px';
      tip.style.top = Math.max(0, top) + 'px';
    }
    function hide() { layer.setAttribute('visibility', 'hidden'); tip.hidden = true; }
    area.addEventListener('pointermove', show);
    area.addEventListener('pointerdown', show);
    area.addEventListener('pointerleave', hide);
  }

  function clear(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const tip = svg.parentNode && svg.parentNode.querySelector('.chart-tip');
    if (tip) tip.hidden = true;
    svg.__hs = null;
    svg.style.display = 'none';
  }

  root.hsplot = hsplot;
  root.hsplot.clear = clear;
})(typeof self !== 'undefined' ? self : this);
