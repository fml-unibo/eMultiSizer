/*
 * validation-page.js - the validation cases of the paper (cases() of
 * multisizer.js), as on the helicopter page: a summary, then one section
 * each with the model against the measurements and, for the cases with a
 * battery, the hover time against the battery capacity.
 */
(function () {
  'use strict';
  const ms = window.multisizer;
  const g0 = ms.baseline().g0;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = (x, d) => (Number.isFinite(x) ? x.toFixed(d) : '');
  const pct = (a, b) => 100 * (a / b - 1);
  const sgn = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1) + ' %';
  const cls = (d) => (Math.abs(d) <= 5 ? 'good' : Math.abs(d) <= 10 ? 'fair' : 'poor');
  const diff = (d) => (Number.isFinite(d) ? `<span class="diff ${cls(d)}">${sgn(d)}</span>` : '');
  const rpm = (w) => w * 30 / Math.PI;

  const CASES = ms.cases().map((c) => {
    const [W, cc, p] = ms.inputs(c.v);
    return Object.assign({}, c, { W, r: ms.hover(W, cc, p) });
  });
  const name = (c) => c.name.replace(/, W0 = .*$/, '');
  const opens = (c) => c.v.m_empty !== undefined && c.v.Ns !== undefined;   // the sizer has its inputs

  // ------------------------------------------------------------ summary
  let wP = 0, wT = 0;
  const rows = CASES.map((c) => {
    const eP = pct(c.r.Pb, c.measured.Pb), eT = c.measured.t ? pct(c.r.t, c.measured.t) : NaN;
    wP = Math.max(wP, Math.abs(eP)); if (Number.isFinite(eT)) wT = Math.max(wT, Math.abs(eT));
    return `<tr><td><a href="#${c.id}">${c.id} ${esc(name(c))}</a></td><td class="num">${f(c.W / g0, 2)}</td>` +
      `<td class="num">${f(c.r.Pb, 0)}</td><td class="num">${f(c.measured.Pb, 0)}</td><td class="num">${diff(eP)}</td>` +
      `<td class="num">${c.measured.t ? f(c.r.t, 1) : ''}</td><td class="num">${f(c.measured.t, 1)}</td><td class="num">${diff(eT)}</td></tr>`;
  }).join('');
  document.getElementById('summary').innerHTML = '<h3>Summary <span class="hint">hover, Section 5 of the paper</span></h3>' +
    '<div class="table-scroll"><table class="details valtable"><thead>' +
    '<tr><th rowspan="2">Multirotor</th><th rowspan="2" class="num">Mass [kg]</th>' +
    '<th colspan="3" class="num">Battery power [W]</th><th colspan="3" class="num">Hover time [min]</th></tr>' +
    '<tr><th class="num">Model</th><th class="num">Measured</th><th class="num">Diff.</th>' +
    '<th class="num">Model</th><th class="num">Measured</th><th class="num">Diff.</th></tr></thead>' +
    `<tbody>${rows}</tbody></table></div>` +
    `<p class="fine">Largest difference: ${wP.toFixed(1)} % on the battery power, ${wT.toFixed(1)} % on the hover time. ` +
    '<span class="diff good">&le; 5 %</span> <span class="diff fair">&le; 10 %</span></p>';

  // ------------------------------------------------------------ one section per case
  const METRICS = [['Pb', 'Battery power', 'W', 1, (r) => r.Pb], ['t', 'Hover time', 'min', 2, (r) => r.t],
    ['Omega', 'Rotor speed', 'RPM', 0, (r) => rpm(r.Omega), rpm], ['Psh', 'Shaft power per rotor', 'W', 1, (r) => r.Psh],
    ['Q', 'Torque per rotor', 'Nm', 3, (r) => r.Q]];
  function table(c) {
    const body = METRICS.filter(([k]) => c.measured[k] !== undefined).map(([k, label, unit, d, model, conv]) => {
      const cv = conv || ((x) => x), m = model(c.r), meas = cv(c.measured[k]);
      return `<tr><td>${label} [${unit}]</td><td class="num">${f(m, d)}</td>` +
        `<td class="num">${c.paper[k] !== undefined ? f(cv(c.paper[k]), d) : ''}</td>` +
        `<td class="num">${f(meas, d)}</td><td class="num">${diff(pct(m, meas))}</td></tr>`;
    }).join('');
    return '<div class="table-scroll"><table class="details valtable"><thead><tr><th>Metric</th><th class="num">Model</th>' +
      `<th class="num">Paper</th><th class="num">Measured</th><th class="num">Diff.</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function inputs(c) {
    const v = c.v, own = [`${v.N} rotors`, `propeller ${v.D} × ${v.pitch} in`, `take-off mass ${f(c.W / g0, 2)} kg`];
    if (v.Ns) own.push(`battery ${v.Ns}S ${v.C0} Ah`);
    own.push(typeof v.eta_e === 'number' ? `motor + ESC efficiency ${v.eta_e}` : 'motor + ESC efficiency: DJI 2212 fit (Fig. 9)');
    return own.join(' · ');
  }

  const box = document.getElementById('cases');
  CASES.forEach((c) => {
    const s = document.createElement('section');
    s.className = 'panel case-section';
    s.id = c.id;
    const chart = c.v.Ns !== undefined && c.measured.t;
    s.innerHTML = `<div class="case-head"><div><h2>${c.id} ${esc(name(c))}</h2><p class="kind">${esc(c.source)}</p></div>` +
      (opens(c) ? `<a class="button primary" href="index.html#case=${c.id}">Open in the sizer →</a>` : '') + '</div>' +
      `<div class="case-body">${chart ? '<figure class="chart"><svg role="img"></svg></figure>' : ''}` +
      `<div>${table(c)}<p class="fine">${esc(inputs(c))}.</p>` +
      (opens(c) ? '' : '<p class="fine">The source gives the take-off mass but not the battery: the hover power is ' +
        'validated, not the hover time, and the case does not open in the sizer.</p>') + '</div></div>';
    box.appendChild(s);
    if (chart) {
      const top = 1.8 * Math.max(c.v.C0, c.best ? c.best.C0 : 0, 1);
      // a case that gives the take-off mass gives its battery mass: the curve uses that specific energy
      const v = Object.assign({}, c.v);
      if (v.m_to && v.m_empty) v.chi = g0 * (v.m_to - v.m_empty) / (v.Ns * 3.7 * v.C0);
      const sw = ms.sweep(v, ms._util.linspace(0, top, 181));
      hsplot(s.querySelector('svg'), {
        aspect: 0.62,
        title: 'Hover time against battery capacity',
        series: [{ x: sw.C0, y: sw.t, label: 'Model' }],
        markers: [{ x: c.v.C0, y: c.r.t, label: 'Model, flight battery', note: `${f(c.r.t, 1)} min` },
          { x: c.v.C0, y: c.measured.t, shape: 'square', color: 1, label: 'Flight test', note: `${f(c.measured.t, 1)} min` }],
        xlabel: `Battery capacity [Ah] (${c.v.Ns}S)`, ylabel: 'Hover time [min]', xlim: [0, top],
      });
    }
  });

  if (location.hash.length > 1) {
    const t = document.getElementById(location.hash.slice(1));
    if (t) t.scrollIntoView();
  }
})();
