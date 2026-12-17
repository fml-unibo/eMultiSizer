/*
 * app.js - the page of eMultiSizer: the four questions of the hover model in
 * multisizer.js (port of the MATLAB package +multisizer), the other propellers
 * of the paper on the same frame (the validation is on validation.html).
 */
(function () {
  'use strict';
  const ms = window.multisizer;
  const CFG = window.EMS_CONFIG;
  const CH = window.EMS_CHROME;
  const $ = (id) => document.getElementById(id);
  const g0 = ms.baseline().g0;

  const FIELDS = ['t_req', 'm_pl', 'P_pl', 'm_empty', 'N', 'D', 'pitch', 'eta_e', 'T_max', 'cbar', 'c75', 'B', 'psi', 'phi',
    'P_av', 'Ns', 'C0', 'K', 'e_b', 'h', 'T'];
  const FRAME = ['m_empty', 'N', 'D', 'pitch', 'eta_e', 'T_max', 'cbar', 'c75', 'B', 'psi', 'phi', 'P_av', 'Ns', 'K', 'e_b', 'h', 'T'];
  const USE = {
    1: ['m_pl', 'P_pl', 'C0'].concat(FRAME),
    2: ['t_req', 'P_pl', 'C0'].concat(FRAME),
    3: ['t_req', 'm_pl', 'P_pl'].concat(FRAME),
    4: ['m_pl', 'P_pl'].concat(FRAME),
  };
  const REQUIRED = { 1: ['m_empty', 'N', 'D', 'pitch', 'Ns', 'C0'], 2: ['m_empty', 'N', 'D', 'pitch', 'Ns', 'C0', 't_req'],
    3: ['m_empty', 'N', 'D', 'pitch', 'Ns', 't_req'], 4: ['m_empty', 'N', 'D', 'pitch', 'Ns'] };
  const DEFAULTS = { m_pl: 0, P_pl: 0, B: 2, psi: 0, phi: 0, h: 0, T: 20 };
  const LABELS = { t_req: 'Required hover time', m_pl: 'Payload mass', P_pl: 'Payload power', m_empty: 'Empty mass (no battery)',
    N: 'Number of rotors', D: 'Propeller diameter', pitch: 'Propeller pitch', eta_e: 'Motor + ESC efficiency', T_max: 'Max thrust per motor',
    cbar: 'Mean blade chord', c75: 'Chord at 75% radius', B: 'Blades per propeller', psi: 'Rotor dihedral angle',
    phi: 'Rotor tilt angle', P_av: 'Avionics power', Ns: 'Cells in series', C0: 'Battery capacity',
    K: 'Usable capacity', e_b: 'Battery specific energy', h: 'Altitude', T: 'Temperature' };
  const UNITS = { t_req: 'min', m_pl: 'kg', P_pl: 'W', m_empty: 'kg', N: '-', D: 'in', pitch: 'in', eta_e: '-', T_max: 'kg',
    cbar: 'mm', c75: 'mm', B: '-', psi: 'deg', phi: 'deg', P_av: 'W', Ns: '-', C0: 'Ah', K: '%', e_b: 'Wh/kg',
    h: 'm', T: 'degC' };
  const QUESTIONS = {
    1: { title: 'Hover time of my multirotor', get: 'the hover time',
      desc: 'You know the multirotor and its battery: get the hover endurance, and how it changes with the battery size.' },
    2: { title: 'Maximum payload of my multirotor', get: 'the maximum payload',
      desc: 'The heaviest payload that still gives the required hover time with this battery.' },
    3: { title: 'Lightest battery for my multirotor', get: 'the battery capacity and mass',
      desc: 'The smallest battery, with the given number of cells, that gives the required hover time.' },
    4: { title: 'Best battery for my multirotor', get: 'the battery of the longest hover',
      desc: 'A bigger battery adds energy but also weight: the battery that gives the longest hover (Section 4.2 of the paper).' },
  };

  const initial = {};
  FIELDS.forEach((id) => { initial[id] = $(id).value; });
  let last = null;
  let tab = 'details';
  let shown = null, current = null;    // the result on screen (its curves and key figures), and how to redraw it
  const refs = {};                       // the reference kept for each question

  const f = (x, d) => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const question = () => +document.querySelector('input[name=question]:checked').value;
  const sgn = (x, d) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(d);
  const battery = (Ns, C0) => `${Ns}S, ${f(C0, 2)} Ah`;
  function g4(x) {
    if (typeof x !== 'number') return String(x);
    if (!Number.isFinite(x)) return 'n/a';
    if (x === 0) return '0';
    const e = Math.floor(Math.log10(Math.abs(x)));
    if (e < -4 || e >= 5) return x.toExponential(3);
    const s = x.toPrecision(4);
    return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
  }

  // ------------------------------------------------------------ state in the URL
  function getState() {
    const s = new URLSearchParams();
    s.set('q', String(question()));
    FIELDS.forEach((id) => { const x = $(id).value.trim(); if (x !== '') s.set(id, x); });
    return s;
  }
  function saveHash() { history.replaceState(null, '', '#' + getState().toString()); }
  function restore() {
    const h = location.hash.replace(/^#/, '');
    if (!h) return false;
    const s = new URLSearchParams(h);
    const c = s.get('case');   // a case of the validation page
    if (c && [...$('example').options].some((o) => o.value === c)) {
      $('example').value = c;
      $('example').dispatchEvent(new Event('change'));
      return 'case';
    }
    if (!s.has('q')) return false;
    const q = Math.min(4, Math.max(1, parseInt(s.get('q'), 10) || 1));
    document.querySelector(`input[name=question][value="${q}"]`).checked = true;
    FIELDS.forEach((id) => {
      const x = s.get(id);
      $(id).value = x !== null ? x : (id in DEFAULTS || id === 't_req' || id === 'K' || id === 'P_av' ? initial[id] : '');
    });
    questionChanged();
    return true;
  }

  // ------------------------------------------------------------ form
  function questionChanged() {
    const q = question(), use = new Set(USE[q]);
    $('qdesc').textContent = QUESTIONS[q].desc;
    // every question takes a few milliseconds: the results follow the inputs, and a Compute button would only raise doubts
    $('compute').hidden = true;
    document.querySelectorAll('.qopt').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
    FIELDS.forEach((id) => { $(id).disabled = !use.has(id); });
    document.querySelectorAll('#inputs [data-f]').forEach((el) => {
      el.hidden = !el.dataset.f.split(' ').some((id) => use.has(id));
    });
    document.querySelectorAll('#inputs fieldset').forEach((fs) => {
      fs.hidden = [...fs.querySelectorAll(':scope > [data-f]')].every((el) => el.hidden);
    });
    document.querySelectorAll('#inputs .req').forEach((el) => {
      const field = el.closest('[data-f]');
      if (field) el.hidden = !field.dataset.f.split(' ').some((id) => REQUIRED[q].includes(id));
    });
    envSummary();
    clearResults();
  }
  function envSummary() {
    const h = Number($('h').value) || 0, T = $('T').value.trim() === '' ? 20 : Number($('T').value);
    $('env-summary').textContent = `${h ? h + ' m' : 'sea level'}, ${T} °C`;
  }

  function readInputs() {
    const q = question(), v = {};
    for (const id of USE[q]) {
      const s = $(id).value.trim();
      if (s === '') { if (id in DEFAULTS) v[id] = DEFAULTS[id]; continue; }
      const x = Number(s);
      if (!Number.isFinite(x)) throw new Error(`"${s}" is not a number (${LABELS[id]}).`);
      v[id] = x;
    }
    for (const r of REQUIRED[q]) if (v[r] === undefined) throw new Error(`Please give the ${LABELS[r].toLowerCase()}.`);
    for (const k of ['N', 'Ns', 'B']) {
      if (v[k] !== undefined && !(Number.isInteger(v[k]) && v[k] >= 1)) throw new Error(`${LABELS[k]} must be a whole number, 1 or more.`);
    }
    if (v.Ns > 6) throw new Error('Cells in series: at most 6. The battery law of the paper is fitted on 1S-6S packs.');
    for (const k of ['m_empty', 'D', 'pitch', 'C0', 'cbar', 'c75', 'eta_e', 'T_max', 'e_b', 'K', 't_req']) {
      if (v[k] !== undefined && !(v[k] > 0)) throw new Error(`${LABELS[k]} must be positive.`);
    }
    if (v.eta_e !== undefined && v.eta_e > 1) throw new Error('The motor + ESC efficiency must be between 0 and 1.');
    if (v.K !== undefined && v.K > 100) throw new Error('The usable capacity must be at most 100%.');
    const t_req = v.t_req;
    delete v.t_req;
    if (v.K !== undefined) v.K /= 100;
    if (v.e_b !== undefined) { v.chi = g0 / v.e_b; delete v.e_b; }
    return [q, v, t_req];
  }

  // ------------------------------------------------------------ results
  function clearResults(msg) {
    $('headline').innerHTML = msg || `<span class="empty">Fill in the required fields to get ${esc(QUESTIONS[question()].get)}.</span>`;
    $('headline').classList.remove('error');
    $('stale').hidden = true;
    $('warnings').hidden = true;
    $('warnchip').hidden = true;
    $('peek').hidden = true;
    $('refnote').hidden = true;
    hsplot.clear($('chart'));
    ['details', 'keys', 'breakdown', 'props'].forEach((id) => { $(id).innerHTML = ''; });
    $('tabs').hidden = true;
    ['copy', 'csv', 'print', 'keepref'].forEach((id) => { $(id).disabled = true; });
    last = null; shown = null; current = null;
    refButton();
  }

  function compute() {
    saveHash();
    try {
      const [q, v, t_req] = readInputs();
      let r, show;
      if (q === 1) { r = ms.endurance(v); show = () => showEndurance(r, v); }
      else if (q === 2) { r = ms.max_payload(v, t_req); show = () => showPayload(r, v); }
      else if (q === 3) { r = ms.battery_for(v, t_req); show = () => showBattery(r, v); }
      else { r = ms.best_battery(v); show = () => showBest(r, v); }
      // outside the model (a figure of merit or an efficiency that is not physical): no numbers, but why
      const bad = (r.warnings || []).concat(r.best ? r.best.warnings || [] : []).find((w) => /not physical/.test(w));
      if (bad) {
        throw new Error(`${bad.replace(/: the model is not valid here\./, '.')} The model is not valid for these inputs: ` +
          'the propellers are too small for this mass, or an input is mistyped.');
      }
      // what the exports quote: the inputs and the link of this computation, not of the form as it is later
      const snap = { q, link: location.href, inputs: USE[q].map((id) => [id, $(id).value.trim()]) };
      current = { show, snap };
      show();
    } catch (err) {
      clearResults('<b>Cannot compute:</b> ' + esc(err.message));
      $('headline').classList.add('error');
      console.error(err);
    }
  }

  const plain = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN);

  function setOutputs(keys, groups) {
    const ref = refs[question()];
    $('keys').innerHTML = keys.map((k) => {
      let delta = '';
      const x = plain(k.value), x0 = ref && ref.keys[k.label];
      if (Number.isFinite(x) && Number.isFinite(x0)) {
        const d = (k.value.split('.')[1] || '').length, dx = x - x0;
        delta = Math.abs(dx) < 0.5 * 10 ** -d ? '<span class="key-delta same">= reference</span>'
          : `<span class="key-delta">${sgn(dx, d)} ${esc(k.unit || '')} vs reference</span>`;
      }
      return `<div class="key${k.bad ? ' bad' : ''}"><span class="key-label">${esc(k.label)}</span>` +
        `<span class="key-value">${esc(k.value)}${k.unit ? ` <small>${esc(k.unit)}</small>` : ''}</span>` +
        (k.sub ? `<span class="key-sub">${esc(k.sub)}</span>` : '') + delta + '</div>';
    }).join('');
    $('details').innerHTML = groups.map((gr) => `<section class="group"><h4>${esc(gr.title)}</h4>` +
      gr.rows.map(([k, x]) => {
        // "Label [unit]": the unit goes next to the value, as on the helicopter page
        const m = /^(.*?) \[(.*)\]$/.exec(k), u = m && m[2] !== '-' ? ` <small>${esc(m[2])}</small>` : '';
        return `<div><span>${esc(m ? m[1] : k)}</span><span>${esc(typeof x === 'number' ? g4(x) : x)}${u}</span></div>`;
      }).join('') +
      '</section>').join('');
  }

  // one short line under the field; the warning below the results gives the details
  const FLAGS = [[/Motor and ESC efficiency not given/, 'eta_e', 'Not given: the result may be less accurate.'],
    [/Propeller outside the tested class/, 'pitch', 'Outside the tested propellers: see the warning.'],
    [/[Tt]emperature/, 'T', 'Outside the validated range: see the warning.']];
  function flags(w) {
    document.querySelectorAll('.field-flag').forEach((el) => el.remove());
    document.querySelectorAll('.field.flagged').forEach((el) => el.classList.remove('flagged'));
    FLAGS.forEach(([re, id, text]) => {
      if (!w.some((t) => re.test(t))) return;
      const fd = $(id).closest('.field');
      if (!fd || fd.hidden || fd.querySelector('.field-flag')) return;
      const p = document.createElement('p');
      p.className = 'field-flag'; p.id = 'flag-' + id; p.textContent = text;
      fd.classList.add('flagged'); fd.appendChild(p);
      $(id).setAttribute('aria-describedby', p.id);
      const d = fd.closest('details'); if (d) d.open = true;
    });
  }

  function warn(w) {
    flags(w);
    const chip = $('warnchip');
    chip.hidden = !w.length;
    chip.textContent = w.length === 1 ? '1 warning' : w.length + ' warnings';
    const box = $('warnings');
    box.hidden = false;
    box.className = 'notes' + (w.length ? ' some' : '');
    box.innerHTML = `<div class="notes-title">${w.length ? (w.length === 1 ? '1 warning' : w.length + ' warnings') : 'No warnings'}</div>` +
      (w.length ? '<ul>' + w.map((t) => `<li>${esc(t.replace(/ degC/g, ' °C'))}</li>`).join('') + '</ul>' : '') +
      // the validity envelope travels with the printed sheet; on screen the warnings above already fire when a design leaves it
      '<p class="scope print-only">Hover only. Planar multirotors with two-bladed propellers of the class tested in the paper ' +
      '(pitch/diameter 0.3–0.6, up to 16 in), LiPo batteries. The motor and ESC are not checked: make sure they ' +
      'give the torque and power of the result.</p>';
  }

  /** rows of the hover point, shared by the four questions */
  function hoverGroups(r, c) {
    return [
      { title: 'Rotor at hover', rows: [['Thrust per rotor [N]', r.T], ['Rotor speed [RPM]', r.rpm],
        ['Tip speed [m/s]', r.Vtip], ['Induced speed [m/s]', r.vi], ['Reynolds number at 75% radius', r.Re],
        ['Figure of merit', r.f], ['Torque per rotor [Nm]', r.Q], ['Shaft power per rotor [W]', r.Psh]] },
      { title: 'Propeller', rows: [['Diameter × pitch [in]', `${g4(c.D / 0.0254)} × ${g4(c.Gamma / 0.0254)}`],
        ['Pitch / diameter', c.Gamma / c.D], ['Mean chord [mm]', g4(c.cbar * 1000) + (c.auto.includes('cbar') ? ' (auto)' : '')],
        ['Chord at 75% radius [mm]', g4(c.c75 * 1000) + (c.auto.includes('c75') ? ' (auto)' : '')], ['Solidity', r.sigma]] },
      { title: 'Electric', rows: [['Motor + ESC efficiency', typeof r.eta_e === 'number' ? g4(r.eta_e) +
        (c.auto.includes('eta_e') ? ' (auto)' : '') : r.eta_e], ['Battery power [W]', r.Pb],
        ['Avionics and payload power [W]', c.Ps]] },
    ];
  }

  /** where the battery power goes, and what the take-off mass is made of */
  function breakdown(r, c, masses) {
    const ideal = c.N * r.Pid, rotor = r.Ph - ideal, elec = r.Ph / r.eta_e - r.Ph;
    const P = [['Ideal induced power', ideal], ['Rotor losses (figure of merit)', rotor],
      ['Motor and ESC losses', elec], ['Avionics and payload', c.Ps]];
    const M = [['Empty multirotor', masses[0]], ['Battery', masses[1]], ['Payload', masses[2]]].filter((x) => x[1] > 1e-9);
    const mt = M.reduce((a, x) => a + x[1], 0);
    const seg = (x, total, i, name, unit, d) => (x / total < 0.002 ? '' :
      `<span class="seg" style="flex-grow:${x};background:var(--b${i + 1})" tabindex="0" data-tip="${esc(name)}: ` +
      `${x.toFixed(d)} ${unit} (${(100 * x / total).toFixed(0)} %)"></span>`);
    const legend = (L, total, unit, d) => '<ul class="bk-legend">' + L.map(([nm, x], i) =>
      `<li><i style="background:var(--b${i + 1})"></i>${esc(nm)} <b>${x.toFixed(d)} ${unit} · ${(100 * x / total).toFixed(0)} %</b></li>`).join('') + '</ul>';
    $('breakdown').innerHTML =
      `<section class="bk bk-power"><h4>Where the battery power goes (hover, ${f(r.Pb, 0)} W)</h4>` +
      `<div class="bk-row"><span class="bk-track"><span class="bk-bar" style="width:100%">` +
      P.map(([nm, x], i) => seg(x, r.Pb, i, nm, 'W', 0)).join('') + '</span></span></div>' + legend(P, r.Pb, 'W', 0) +
      '<p class="bk-hint">Ideal power of momentum theory, plus the rotor losses (the figure of merit), plus the losses ' +
      'of motors and ESCs, plus avionics and payload: their sum is the power drawn from the battery.</p></section>' +
      `<section class="bk bk-mass"><h4>What the take-off mass is made of</h4>` +
      `<div class="bk-row"><span class="bk-track"><span class="bk-bar" style="width:100%">` +
      M.map(([nm, x], i) => seg(x, mt, i, nm, 'kg', 2)).join('') + '</span></span></div>' + legend(M, mt, 'kg', 2) + '</section>';
  }

  /** the propellers of Table 1 on this frame */
  function propellers(v) {
    let rows;
    try { rows = ms.compare_propellers(v); } catch (e) { $('props').innerHTML = ''; return; }
    const hasC0 = Number.isFinite(rows[0].t);
    const bestT = Math.max(...rows.map((r) => (hasC0 ? r.t : r.t_best)));
    $('props').innerHTML = '<section class="bk"><h4>The propellers tested in the paper, on this multirotor</h4>' +
      '<table class="bk-table"><thead><tr><th>Propeller</th><th>D × pitch [in]</th>' +
      (hasC0 ? `<th>Hover time, ${f(v.C0, 1)} Ah [min]</th>` : '') +
      '<th>Best battery [Ah]</th><th>Its hover time [min]</th></tr></thead><tbody>' +
      rows.map((r) => `<tr${(hasC0 ? r.t : r.t_best) === bestT ? ' class="best"' : ''}><td>${esc(r.name)}</td>` +
        `<td style="white-space:nowrap">${r.D} × ${r.pitch}</td>` + (hasC0 ? `<td>${f(r.t, 1)}</td>` : '') +
        `<td>${f(r.C0_best, 1)}</td><td>${f(r.t_best, 1)}</td></tr>`).join('') + '</tbody></table>' +
      '<p class="bk-hint">Same frame, battery cells and efficiency; the mass of the propellers is not changed. ' +
      'Bigger propellers hover with less power, but the model does not check that they fit the frame or that the ' +
      'motors give their torque: compare only propellers that your frame and motors can take.</p></section>';
  }

  function setTab(id) {
    tab = id;
    ['details', 'breakdown', 'props'].forEach((t) => {
      const b = $('tab-' + t), on = t === id;
      b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      $(t).hidden = !on;
    });
  }

  function finish(head, keys, groups, warnings, r, c, v, masses) {
    $('headline').innerHTML = head;
    $('headline').classList.remove('error');   // a value typed on the way may have failed
    setOutputs(keys, groups);
    breakdown(r, c, masses);
    propellers(v);
    $('tabs').hidden = false;
    setTab(tab);
    warn(warnings);
    shown.keys = {};
    keys.forEach((k) => { const x = plain(k.value); if (Number.isFinite(x)) shown.keys[k.label] = x; });
    refNote();
    refButton();
    ['copy', 'csv', 'print', 'keepref'].forEach((id) => { $(id).disabled = false; });
    $('stale').hidden = true;
    $('peek-text').innerHTML = keys.length ? `${esc(keys[0].label)} <b>${esc(keys[0].value)} ${esc(keys[0].unit || '')}</b>` : '';
    peek();
    const tmp = document.createElement('div');
    tmp.innerHTML = head;
    last = { head: tmp.textContent, rows: groups.flatMap((gr) => gr.rows), warnings, snap: current.snap };
  }

  // ------------------------------------------------------------ chart, reference
  /** draws the chart of the result, with the curves of the reference (dashed) if one is kept */
  function chart(o) {
    const own = o.series.map((s, i) => Object.assign({ color: s.axis === 'right' ? 1 : i }, s));
    shown = { series: own, markers: o.markers || [] };
    const ref = refs[question()];
    const series = ref ? own.concat(ref.series.map((s) => Object.assign({}, s, { dash: true, label: s.label + ', reference' })))
      : own;
    // the markers of the reference too (optimum, design...), dashed and under the current ones
    const markers = ref ? ref.markers.map((p) => Object.assign({}, p, { ref: true, label: (p.label || '') + ', reference' }))
      .concat(shown.markers) : shown.markers;
    hsplot($('chart'), Object.assign({}, o, { series, markers }));
  }

  function refButton() {
    const has = !!refs[question()];
    $('keepref').querySelector('span').textContent = has ? 'Clear reference' : 'Keep as reference';
    $('keepref').classList.toggle('on', has);
  }

  const fieldValues = () => Object.fromEntries(USE[question()].map((id) => [id, $(id).value.trim()]));

  /** which inputs differ from the reference */
  function refNote() {
    const ref = refs[question()], n = $('refnote');
    n.hidden = !ref;
    if (!ref) return;
    const now = fieldValues();
    const ch = Object.keys(now).filter((id) => now[id] !== (ref.fields[id] || '')).map((id) => {
      const a = (ref.fields[id] || '') === '' ? 'auto' : ref.fields[id], b = now[id] === '' ? 'auto' : now[id];
      const u = UNITS[id] === '-' ? '' : ' ' + UNITS[id].replace('degC', '°C');
      return `${esc(LABELS[id])} <b>${esc(a)} → ${esc(b)}</b>${esc(u)}`;
    });
    n.innerHTML = '<span class="refnote-title">Compared with the reference (dashed curves)</span> ' +
      (ch.length ? 'changed: ' + ch.join(', ') + '.' : 'no input changed yet: edit the inputs and compute.');
  }

  function toggleRef() {
    const q = question();
    if (refs[q]) delete refs[q];
    else if (shown) refs[q] = { series: shown.series, markers: shown.markers, keys: shown.keys, fields: fieldValues() };
    if (current && last) current.show();
    else refButton();
  }

  /** hover time against capacity, with markers */
  /** the advice next to the best battery: the smallest one with 90% of its hover time, and the thrust limit */
  function advice(v, best) {
    const near = best.at_bound ? null : ms.battery_for(v, 0.9 * best.t);
    return { near: near && near.feasible ? near : null, Cthr: ms.max_battery_for_thrust(v) };
  }
  const nearMark = (a) => (a.near ? [{ x: a.near.C0, y: a.near.t, shape: 'dot', label: '90% of best',
    note: `${f(a.near.t, 1)} min, ${f(a.near.C0, 1)} Ah` }] : []);
  /** sentences of the advice, for the headline */
  function adviceText(a, Cbig) {
    let s = a.near ? ` ${f(a.near.C0, 1)} Ah (${f(a.near.m_batt, 2)} kg) already give 90% of the longest hover.` : '';
    if (a.Cthr === 0) s += ' Even without battery the thrust-to-weight ratio is below 2.';
    else if (Number.isFinite(a.Cthr) && Cbig > a.Cthr) s += ` Above ${f(a.Cthr, 1)} Ah the thrust-to-weight ratio falls below 2.`;
    return s;
  }
  /** rows of the advice, for the details */
  function adviceRows(a, v, W) {
    const rows = a.near ? [['90% of the longest hover with [Ah]', a.near.C0]] : [];
    if (Number.isFinite(a.Cthr)) {
      rows.push(['Thrust-to-weight ratio [-]', v.N * v.T_max * g0 / W]);
      if (a.Cthr > 0) rows.push(['Thrust-to-weight 2 up to [Ah]', a.Cthr]);
    }
    return rows;
  }

  function capacityChart(v, Cmax, markers, hlines, a) {
    const s = ms.sweep(v, ms._util.linspace(0, Cmax, 241));
    const vlines = a && a.Cthr > 0 && a.Cthr < Cmax ? [{ x: a.Cthr, label: 'T/W = 2' }] : [];
    chart({
      title: 'Hover time against battery capacity',
      series: [{ x: s.C0, y: s.t, label: 'Hover time' }], markers, hlines: hlines || [], vlines,
      xlabel: `Battery capacity [Ah] (${v.Ns}S)`, ylabel: 'Hover time [min]', xlim: [0, Cmax],
    });
  }

  function showEndurance(e, v) {
    const best = ms.best_battery(v), a = advice(v, best);
    capacityChart(v, Math.max(1.6 * best.C0, 1.2 * v.C0), [
      { x: v.C0, y: e.t, label: 'Your battery', note: `${f(e.t, 1)} min` }].concat(nearMark(a), [
      { x: best.C0, y: best.t, shape: 'square', label: 'Best battery', note: `${f(best.t, 1)} min, ${f(best.C0, 1)} Ah` }]), [], a);
    finish(`Hover time <b>${f(e.t, 1)} min</b> with ${battery(v.Ns, v.C0)}; take-off mass ${f(e.m_to, 2)} kg. ` +
      `The longest hover of this frame is ${f(best.t, 1)} min, with ${f(best.C0, 1)} Ah.` +
      adviceText(a, Math.max(best.C0, v.C0)), [
      { label: 'Hover time', value: f(e.t, 1), unit: 'min' },
      { label: 'Battery power', value: f(e.Pb, 0), unit: 'W', sub: `${f(e.I, 1)} A, ${f(e.C_rate, 1)} C` },
      { label: 'Take-off mass', value: f(e.m_to, 2), unit: 'kg', sub: `battery ${f(e.m_batt, 2)} kg` },
      { label: 'Best battery', value: f(best.C0, 1), unit: 'Ah', sub: `${f(best.t, 1)} min` },
    ], [
      { title: 'Performance', rows: [['Hover time [min]', e.t], ['Take-off mass [kg]', e.m_to],
        ['Battery', battery(v.Ns, v.C0)], ['Battery mass [kg]', e.m_batt], ['Battery energy [Wh]', e.E_batt],
        ['Battery current [A]', e.I], ['Discharge rate [C]', e.C_rate]].concat(adviceRows(a, v, e.W)) },
    ].concat(hoverGroups(e.r, e.c)), e.warnings, e.r, e.c, v, [v.m_empty, e.m_batt, v.m_pl]);
  }

  function showPayload(m, v) {
    const e = ms.endurance(Object.assign({}, v, { m_pl: 0 }));
    const top = m.feasible ? Math.max(1.5 * m.m_pl, 0.2 * v.m_empty) : 0.5 * v.m_empty;
    const xs = ms._util.linspace(0, top, 161);
    const ts = xs.map((x) => ms.endurance(Object.assign({}, v, { m_pl: x })).t);
    chart({
      title: 'Hover time against payload',
      series: [{ x: xs, y: ts, label: 'Hover time' }],
      hlines: [{ y: m.t_req, label: `required ${f(m.t_req, 1)} min` }],
      markers: m.feasible ? [{ x: m.m_pl, y: m.t, label: 'Maximum payload', note: `${f(m.m_pl, 2)} kg` }] : [],
      xlabel: 'Payload [kg]', ylabel: 'Hover time [min]', xlim: [0, top],
    });
    const head = m.feasible
      ? `Maximum payload <b>${f(m.m_pl, 2)} kg</b> for ${f(m.t_req, 1)} min of hover; take-off mass ${f(m.m_to, 2)} kg.`
      : `<b>${f(m.t_req, 1)} min of hover is not reachable</b>, not even without payload: the multirotor hovers ${f(e.t, 1)} min.`;
    const keys = m.feasible ? [
      { label: 'Maximum payload', value: f(m.m_pl, 2), unit: 'kg' },
      { label: 'Hover time', value: f(m.t, 1), unit: 'min' },
      { label: 'Take-off mass', value: f(m.m_to, 2), unit: 'kg' },
      { label: 'Battery power', value: f(m.Pb, 0), unit: 'W' },
    ] : [
      { label: 'Required hover time', value: f(m.t_req, 1), unit: 'min', sub: 'not reachable', bad: true },
      { label: 'Hover time without payload', value: f(e.t, 1), unit: 'min' },
    ];
    finish(head, keys, [{ title: 'Payload', rows: [['Maximum payload [kg]', m.m_pl], ['Hover time [min]', m.t],
      ['Hover time without payload [min]', e.t], ['Take-off mass [kg]', m.m_to]] }].concat(hoverGroups(m.r, m.c)),
    m.warnings, m.r, m.c, Object.assign({}, v, { m_pl: m.feasible ? m.m_pl : 0 }),
    [v.m_empty, e.m_batt, m.feasible ? m.m_pl : 0]);
  }

  function showBattery(b, v) {
    const best = b.best, a = advice(v, best);
    const marks = nearMark(a).concat([{ x: best.C0, y: best.t, shape: 'square', label: 'Best battery', note: `${f(best.t, 1)} min` }]);
    if (b.feasible) marks.unshift({ x: b.C0, y: b.t, label: 'Smallest battery', note: `${f(b.C0, 2)} Ah` });
    capacityChart(v, 1.6 * best.C0, marks, [{ y: b.t_req, label: `required ${f(b.t_req, 1)} min` }], a);
    if (!b.feasible) {
      finish(`<b>${f(b.t_req, 1)} min of hover is not reachable</b> with this frame: the longest hover is ` +
        `${f(best.t, 1)} min, with ${f(best.C0, 1)} Ah.` + adviceText(a, best.C0), [
        { label: 'Required hover time', value: f(b.t_req, 1), unit: 'min', sub: 'not reachable', bad: true },
        { label: 'Longest hover', value: f(best.t, 1), unit: 'min', sub: `with ${f(best.C0, 1)} Ah` },
      ], [{ title: 'Best battery', rows: [['Capacity [Ah]', best.C0], ['Hover time [min]', best.t],
        ['Take-off mass [kg]', best.m_to]].concat(adviceRows(a, v, best.W)) }].concat(hoverGroups(best.r, best.c)),
      b.warnings, best.r, best.c, v, [v.m_empty, best.m_batt, v.m_pl]);
      return;
    }
    const E = v.Ns * 3.7 * b.C0;
    finish(`Battery <b>${battery(v.Ns, b.C0)}</b> (${f(b.m_batt, 2)} kg, ${f(E, 0)} Wh): ${f(b.t, 1)} min of hover, ` +
      `take-off mass ${f(b.m_to, 2)} kg.` + adviceText(a, Math.max(b.C0, best.C0)), [
      { label: 'Battery', value: f(b.C0, 2), unit: 'Ah', sub: `${v.Ns}S LiPo` },
      { label: 'Battery mass', value: f(b.m_batt, 2), unit: 'kg', sub: `${f(E, 0)} Wh` },
      { label: 'Hover time', value: f(b.t, 1), unit: 'min' },
      { label: 'Take-off mass', value: f(b.m_to, 2), unit: 'kg' },
    ], [{ title: 'Battery', rows: [['Capacity [Ah]', b.C0], ['Battery mass [kg]', b.m_batt], ['Energy [Wh]', E],
      ['Hover time [min]', b.t], ['Take-off mass [kg]', b.m_to], ['Best battery [Ah]', best.C0],
      ['Its hover time [min]', best.t]].concat(adviceRows(a, v, b.W)) }].concat(hoverGroups(b.r, b.c)), b.warnings, b.r, b.c, v, [v.m_empty, b.m_batt, v.m_pl]);
  }

  function showBest(b, v) {
    const a = advice(v, b);
    capacityChart(v, 1.8 * b.C0, nearMark(a).concat([{ x: b.C0, y: b.t, label: 'Best battery', note: `${f(b.t, 1)} min, ${f(b.C0, 1)} Ah` }]), [], a);
    const at90 = a.near;   // null when the search found no maximum (at its bound)
    const E = v.Ns * 3.7 * b.C0;
    finish(`Best battery <b>${battery(v.Ns, b.C0)}</b> (${f(b.m_batt, 2)} kg): <b>${f(b.t, 1)} min</b> of hover, ` +
      `take-off mass ${f(b.m_to, 2)} kg.` + (at90 ? ` The maximum is flat: ${f(at90.C0, 1)} Ah (${f(at90.m_batt, 2)} kg) ` +
      'already give 90% of it.' : '') + adviceText({ near: null, Cthr: a.Cthr }, b.C0), [
      { label: 'Best battery', value: f(b.C0, 1), unit: 'Ah', sub: `${v.Ns}S, ${f(b.m_batt, 2)} kg, ${f(E, 0)} Wh` },
      { label: 'Longest hover', value: f(b.t, 1), unit: 'min' },
      { label: 'Take-off mass', value: f(b.m_to, 2), unit: 'kg' },
    ].concat(at90 ? [{ label: '90% of it with', value: f(at90.C0, 1), unit: 'Ah', sub: `${f(at90.m_batt, 2)} kg` }] : []), [{ title: 'Best battery', rows: [['Capacity [Ah]', b.C0], ['Battery mass [kg]', b.m_batt], ['Energy [Wh]', E],
      ['Hover time [min]', b.t], ['Take-off mass [kg]', b.m_to], ['Battery / take-off mass', b.m_batt / b.m_to],
      ['Closed-form estimate of the take-off mass [kg] (Eq. 34)', b.W_approx / g0]]
      .concat(adviceRows({ near: null, Cthr: a.Cthr }, v, b.W)) }].concat(hoverGroups(b.r, b.c)),
    b.warnings, b.r, b.c, v, [v.m_empty, b.m_batt, v.m_pl]);
  }

  // ------------------------------------------------------------ export
  function resultText() {
    const lines = [`${CFG.APP_NAME} ${CFG.VERSION}: ${QUESTIONS[last.snap.q].title}`, '', last.head, ''];
    last.rows.forEach(([k, x]) => lines.push(`${k}: ${typeof x === 'number' ? g4(x) : x}`));
    if (last.warnings.length) lines.push('', 'Warnings:', ...last.warnings.map((w) => '- ' + w));
    lines.push('', `Model: ${CH.citation()}`, 'Inputs: ' + last.snap.link);
    return lines.join('\n');
  }
  function csvText() {
    const { q, link, inputs } = last.snap;
    const rows = [[CFG.APP_NAME, CFG.VERSION], ['question', QUESTIONS[q].title], ['link', link], [],
      ['input', 'value', 'unit']];
    inputs.forEach(([id, x]) => rows.push([LABELS[id], x, UNITS[id]]));
    rows.push([], ['result', 'value']);
    last.rows.forEach(([k, x]) => rows.push([k, x]));
    rows.push([], ['warning']);
    last.warnings.forEach((w) => rows.push([w]));
    rows.push([], ['model', CH.citation()]);
    const cell = (x) => { const t = String(x === undefined ? '' : x); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function downloadCsv() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csvText()], { type: 'text/csv;charset=utf-8' }));
    a.download = `${CFG.APP_NAME}_q${last.snap.q}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ------------------------------------------------------------ examples (the validation cases with a battery)
  const CASES = ms.cases();
  const EXAMPLES = CASES.filter((c) => c.v.m_empty !== undefined && c.v.Ns !== undefined);
  EXAMPLES.forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = `${c.id}: ${c.name.replace(/, W0 = .*$/, '')}${c.id >= 'MR6' ? ` (${c.v.m_empty.toFixed(2)} kg empty)` : ''}`;
    $('example').appendChild(o);
  });
  $('example').addEventListener('change', () => {
    const c = CASES.find((x) => x.id === $('example').value);
    if (!c) {   // back to your own values: the starting values of the page
      FIELDS.forEach((id) => { $(id).value = initial[id]; });
      document.querySelectorAll('#inputs details.more').forEach((d) => { d.open = false; });
      questionChanged(); saveHash(); compute();
      return;
    }
    const v = c.v;
    // the form has no density or battery coefficients: the altitude gives the density of the case,
    // and the specific energy its battery mass (from the take-off mass, when the case gives it)
    const p = v.rho * 287.05 * (v.T + 273.15);
    const h = Math.round((1 - Math.pow(p / 101325, 1 / 5.25588)) / 2.25577e-5);
    const e_b = v.m_to ? v.Ns * 3.7 * v.C0 / (v.m_to - v.m_empty) : g0 / v.chi;
    const set = { m_empty: +v.m_empty.toFixed(3), N: v.N, D: v.D, pitch: v.pitch, cbar: v.cbar, c75: v.c75, B: 2,
      psi: v.psi || 0, phi: v.phi || 0, P_av: v.P_av, eta_e: typeof v.eta_e === 'number' ? v.eta_e : '', Ns: v.Ns,
      C0: v.C0, K: Math.round(100 * v.K), e_b: +e_b.toFixed(1), h, T: v.T, m_pl: 0, P_pl: 0, T_max: '' };
    Object.entries(set).forEach(([id, x]) => { $(id).value = x === undefined ? '' : String(x); });
    if (v.eta_e === 'dji2212') {
      // the DJI 2212 fit of the paper at the hover point of this case
      const [W, cc, p] = ms.inputs(v); $('eta_e').value = ms.hover(W, cc, p).eta_e.toFixed(3);
    }
    questionChanged(); compute();
  });

  // ------------------------------------------------------------ tooltip of the bars (pointer, keyboard focus, tap)
  (function bkTip() {
    const tip = document.createElement('div');
    tip.className = 'bk-tip'; tip.hidden = true;
    document.body.appendChild(tip);
    const show = (e, s) => {
      tip.textContent = s.dataset.tip; tip.hidden = false;
      const r = s.getBoundingClientRect();
      const x = e && e.clientX !== undefined && e.type !== 'focusin' ? e.clientX : r.left + r.width / 2;
      tip.style.left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2)) + 'px';
      tip.style.top = (r.top + window.scrollY - tip.offsetHeight - 8) + 'px';
    };
    const box = $('breakdown');
    box.addEventListener('pointermove', (e) => { const s = e.target.closest('.seg'); if (s) show(e, s); else tip.hidden = true; });
    box.addEventListener('pointerleave', () => { tip.hidden = true; });
    box.addEventListener('focusin', (e) => { const s = e.target.closest('.seg'); if (s) show(e, s); });
    box.addEventListener('focusout', () => { tip.hidden = true; });
  })();

  // ------------------------------------------------------------ print
  /** the inputs of the question, as printed above the results (the form itself is not printed) */
  function printSheet() {
    const q = question();
    const ids = [...$('inputs').querySelectorAll('input[id]')].map((el) => el.id).filter((id) => USE[q].includes(id));
    const rows = ids.map((id) => {
      const s = $(id).value.trim();
      const unit = UNITS[id] === '-' ? '' : UNITS[id].replace('degC', '°C');
      const val = s === '' ? (id in DEFAULTS ? `${DEFAULTS[id]} ${unit}` : 'auto') : `${s} ${unit}`;
      return [LABELS[id], val.trim(), s === '' && !(id in DEFAULTS) && 'auto'];
    });
    const ex = $('example').value ? ` · ${esc($('example').selectedOptions[0].textContent)}` : '';
    $('print-sheet').innerHTML = `<h2>${esc(QUESTIONS[q].title)}</h2>` +
      `<p class="ps-meta">${new Date().toLocaleString()}${ex} · empty fields (auto) get the default of the model</p>` +
      `<dl>${rows.map(([k, v, auto]) => `<div><dt>${esc(k)}</dt><dd${auto ? ` class="${auto}"` : ''}>${esc(v)}</dd></div>`).join('')}</dl>`;
  }
  const PRINT_W = 700;   // A4 less the margins, in CSS px
  window.addEventListener('beforeprint', () => {
    printSheet();
    if (!current || !shown) return;
    $('chart').parentElement.style.width = PRINT_W + 'px';
    current.show();
  });
  window.addEventListener('afterprint', () => {
    if (!current || !shown) return;
    $('chart').parentElement.style.width = '';
    current.show();
  });

  // ------------------------------------------------------------ phone: a bar with the answer when the results are off screen
  let resultsVisible = false;
  function peek() { $('peek').hidden = !$('keys').children.length || resultsVisible || window.innerWidth > 960; }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { resultsVisible = es[0].isIntersecting; peek(); }, { threshold: 0.05 });
    io.observe($('results'));
  }
  window.addEventListener('resize', peek);

  // the export menu closes after a choice, on Escape and on a click elsewhere
  const menu = $('exportmenu');
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('.menu-list button');
    if (b) setTimeout(() => { menu.open = false; }, b.id === 'copy' ? 900 : 0);  // "Copied" shows before it closes
  });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); } });

  // info buttons: hover and focus show the text; a tap toggles it on touch screens.
  // The note lives on the page, not in the button: the form scrolls on its own and would cut it off.
  (function infoTips() {
    const tip = document.createElement('div');
    tip.className = 'info-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    let owner = null;
    const show = (b) => {
      owner = b; tip.textContent = b.dataset.tip; tip.hidden = false;
      const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left - 8)) + 'px';
      // above the button, or below it when there is no room above
      tip.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8) + 'px';
    };
    const hide = (b) => { if (!b || b === owner) { tip.hidden = true; owner = null; } };
    document.querySelectorAll('button.tip').forEach((b) => {
      b.addEventListener('pointerenter', () => { if (!b.classList.contains('shut')) show(b); });
      b.addEventListener('pointerleave', () => { b.classList.remove('shut'); if (!b.classList.contains('open')) hide(b); });
      b.addEventListener('focus', () => show(b));
      b.addEventListener('click', () => {
        const open = !b.classList.contains('open');
        b.classList.toggle('open', open);
        b.classList.toggle('shut', !open);   // closed by a click: hover does not reopen it until the pointer leaves
        if (open) show(b); else hide(b);
      });
      b.addEventListener('blur', () => { b.classList.remove('open', 'shut'); hide(b); });
    });
    // the note is fixed to the window: it goes when the page or the form scrolls under it
    window.addEventListener('scroll', () => hide(), true);
    window.addEventListener('resize', () => hide());
  })();

  // ------------------------------------------------------------ wiring
  document.querySelectorAll('input[name=question]').forEach((r) => r.addEventListener('change', () => {
    questionChanged(); saveHash(); compute();
  }));
  // the results follow the inputs as they are typed (a few milliseconds per computation)
  let timer = null;
  FIELDS.forEach((id) => $(id).addEventListener('input', () => {
    if (id === 'h' || id === 'T') envSummary();
    $('example').value = '';
    // no export until the new inputs are computed: it would pair them with the old results
    ['copy', 'csv'].forEach((b) => { $(b).disabled = true; });
    clearTimeout(timer);
    timer = setTimeout(() => compute(), 250);
  }));
  const TABS = ['details', 'breakdown', 'props'];
  TABS.forEach((t) => $('tab-' + t).addEventListener('click', () => setTab(t)));
  $('tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = TABS[(TABS.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    setTab(next); $('tab-' + next).focus(); e.preventDefault();
  });
  $('keepref').addEventListener('click', toggleRef);
  $('inputs').addEventListener('submit', (e) => { e.preventDefault(); compute(); });
  $('reset').addEventListener('click', () => {
    FIELDS.forEach((id) => { $(id).value = initial[id]; });
    $('example').value = '';
    questionChanged(); saveHash(); compute();
  });
  $('copy').addEventListener('click', () => { if (last) CH.copy(resultText(), $('copy')); });
  $('csv').addEventListener('click', () => { if (last) downloadCsv(); });
  $('print').addEventListener('click', () => window.print());
  // to the warnings without '#warnings' in the address, which holds the inputs
  $('warnchip').addEventListener('click', (e) => { e.preventDefault(); $('warnings').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('link').addEventListener('click', () => { saveHash(); CH.copy(location.href, $('link')); });
  window.addEventListener('hashchange', () => { if (restore() === true) compute(); });

  const restored = restore();
  if (restored === true) compute();
  if (!restored) { questionChanged(); compute(); }
})();
