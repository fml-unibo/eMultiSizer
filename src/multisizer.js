/*
 * multisizer.js - JavaScript port of the MATLAB package +multisizer (hover
 * performance and optimal battery of battery-powered multirotors), after
 * de Angelis, Giulietti, Rossetti, Bellani, Aerospace Science and Technology
 * 118 (2021) 107057 ("the paper").
 *
 * The MATLAB code is the reference implementation (repository "multisizer"):
 * every function here mirrors the MATLAB function of the same name, and
 * test/multisizer.test.js checks the two against fixtures produced by MATLAB.
 *
 * Units of the inputs: masses in kg, propeller diameter and pitch in inches,
 * chords in mm, angles in degrees, powers in W, capacity in Ah, temperature in
 * degC; times in min. A missing input is undefined, null or '' (auto value).
 *
 * Needs numeric.js (fminbnd and fzero, as in MATLAB).
 * Works as a classic <script> (global `multisizer`) and as a CommonJS module.
 */
(function (root, factory) {
  const num = typeof module === 'object' && module.exports ? require('./numeric.js') : root.EMS_NUMERIC;
  const lib = factory(num);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.multisizer = lib;
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const { fminbnd, fzero, opt, given } = U;
  const cosd = (x) => Math.cos(x * Math.PI / 180);
  const map = (x, fn) => (Array.isArray(x) ? x.map(fn) : fn(x));
  function need(v, fields) {
    for (const f of fields) if (!given(v[f])) throw new Error('Missing input: ' + f + '.');
  }

  /** baseline.m */
  function baseline() {
    return {
      g0: 9.80665, Cla: 2 * Math.PI,
      v: [-9.144e-2, 2.599, 2.525, 7.784e-1], q: 1.757, r: -5.831e-1,
      fh: [17.03, -56.28, 50.61, 5.19e-5, -6.034e-5, -1.033e-10],
      chi: 0.0596, K: 0.8, Vcell: 3.7, P_av: 5, eta_e: 0.75,
      kc: 0.0856, kc75: 0.0842,
    };
  }

  /** battery_law.m: [delta, eps, beta] for Ns cells at tau degC; the law is fitted on 1S-6S packs */
  function battery_law(Ns, tau) {
    if (!(Number.isInteger(Ns) && Ns >= 1 && Ns <= 6)) {
      throw new Error(`The battery law is valid for 1 to 6 cells in series, not ${Ns}.`);
    }
    const d0 = -0.1067 * Ns ** 3 + 0.8960 * Ns ** 2 + 2.488 * Ns + 0.6299;
    const e0 = 2.917e-4 * Ns ** 3 - 1.375e-3 * Ns ** 2 + 3.083e-3 * Ns - 1.041;
    const b0 = 0.9664, dt = tau - 23;
    return [d0 * (1 - 0.0046 * dt), e0 * (1 - 0.0024 * dt), b0 * (1 - 0.0011 * dt)];
  }

  /** flight_time.m [min] */
  function flight_time(Pb, C0, c) {
    return 60 * c.delta * Math.pow(Pb, c.eps) * Math.pow(c.K * C0, c.beta);
  }

  /** efficiency.m: a number, or 'dji2212' (fit of Fig. 9) */
  function efficiency(eta_e, Omega, Q) {
    if (typeof eta_e === 'string') {
      if (eta_e.toLowerCase() !== 'dji2212') throw new Error('Unknown efficiency model: ' + eta_e + '.');
      return 7.145e-2 + 1.259e-3 * Omega + 0.4377 * Q - 7.513e-7 * Omega * Omega
        + 1.284e-3 * Omega * Q - 10.13 * Q * Q;
    }
    return eta_e;
  }

  /** hover.m for one weight W [N] (the MATLAB function is vectorized over W) */
  function hover1(W, c, p) {
    const R = c.D / 2, A = Math.PI * R * R, GD = c.Gamma / c.D;
    const r = { W };
    r.sigma = c.B * c.cbar / (Math.PI * R);
    r.T = W / (c.N * cosd(c.psi) * cosd(c.phi));
    r.vi = Math.sqrt(r.T / (2 * c.rho * A));
    r.Pid = r.T * r.vi;
    r.theta75 = Math.atan(c.Gamma / (0.75 * Math.PI * c.D));
    r.ktip = 0.25 * (1 + Math.sqrt(1 + 64 / 3 * r.theta75 / (r.sigma * p.Cla))) / (r.theta75 / 3);
    r.Vtip_BET = r.ktip * r.vi;
    const G = (p.v[0] + p.v[1] * GD ** p.q) * (p.v[2] + p.v[3] * r.vi ** p.r);
    r.xi = r.sigma * G / (GD * GD);
    r.Vtip = r.xi * r.Vtip_BET;
    r.Omega = r.Vtip / R; r.rpm = r.Omega * 30 / Math.PI;
    r.V75 = Math.sqrt(r.vi * r.vi + (0.75 * r.Vtip) ** 2);
    r.Re = c.rho * c.c75 * r.V75 / c.mu;
    const h = p.fh;
    r.f0 = GD * GD * (h[0] + h[1] * GD + h[2] * GD * GD);
    r.f1 = GD * GD * (h[3] + h[4] * GD);
    r.f2 = GD * GD * h[5];
    r.f = r.f0 + r.f1 * r.Re + r.f2 * r.Re * r.Re;
    r.Psh = r.Pid / r.f; r.Ph = c.N * r.Psh;
    r.Q = r.Psh / r.Omega;
    r.eta_e = efficiency(c.eta_e, r.Omega, r.Q);
    r.Pb = c.Ps + r.Ph / r.eta_e;
    r.Wb = W - c.W0;
    if (!given(c.Ns)) { r.C0 = NaN; r.t = NaN; return r; }
    r.C0 = given(c.C0) ? c.C0 : r.Wb / (c.chi * c.V0);
    const ok = r.C0 > 0 && r.f > 0 && r.f < 1 && r.eta_e > 0 && r.Pb > 0;
    r.t = ok ? flight_time(r.Pb, r.C0, c) : 0;
    return r;
  }
  function hover(W, c, p) {
    return hover1(W, c, p || baseline());
  }

  /** inputs.m: [W, c, p] */
  function inputs(v, p) {
    p = p || baseline();
    const g = p.g0, c = { auto: [] };
    need(v, ['N', 'D', 'pitch']);
    c.N = v.N; c.B = opt(v, 'B', 2);
    c.D = v.D * 0.0254; c.Gamma = v.pitch * 0.0254;
    if (given(v.cbar)) c.cbar = v.cbar / 1000; else { c.cbar = p.kc * c.D; c.auto.push('cbar'); }
    if (given(v.c75)) c.c75 = v.c75 / 1000; else { c.c75 = p.kc75 * c.D; c.auto.push('c75'); }
    c.psi = opt(v, 'psi', 0); c.phi = opt(v, 'phi', 0);
    if (given(v.eta_e)) c.eta_e = v.eta_e; else { c.eta_e = p.eta_e; c.auto.push('eta_e'); }
    c.Ps = opt(v, 'P_av', p.P_av) + opt(v, 'P_pl', 0);
    c.T_max = given(v.T_max) ? v.T_max * g : null;          // [N], null if not given
    c.T = opt(v, 'T', 15); c.h = opt(v, 'h', 0);
    const Tk = c.T + 273.15;
    const pressure = 101325 * Math.pow(1 - 2.25577e-5 * c.h, 5.25588);
    c.rho = opt(v, 'rho', pressure / (287.05 * Tk));
    c.mu = opt(v, 'mu', 1.458e-6 * Math.pow(Tk, 1.5) / (Tk + 110.4));
    c.Ns = opt(v, 'Ns', null); c.C0 = opt(v, 'C0', null);
    c.K = opt(v, 'K', p.K); c.chi = opt(v, 'chi', p.chi);
    if (given(c.Ns)) {
      c.V0 = c.Ns * p.Vcell;
      const [d, e, b] = battery_law(c.Ns, c.T);
      c.delta = opt(v, 'delta', d); c.eps = opt(v, 'eps', e); c.beta = opt(v, 'beta', b);
    }
    c.W0 = (given(v.m_empty) ? v.m_empty : NaN) * g + opt(v, 'm_pl', 0) * g;
    let W = null;
    if (given(v.m_to)) W = v.m_to * g;
    else if (!Number.isNaN(c.W0) && given(c.C0) && given(c.Ns)) W = c.W0 + c.chi * c.V0 * c.C0;
    return [W, c, p];
  }

  /** checks.m */
  function checks(r, c) {
    const w = [];
    const GD = c.Gamma / c.D, Din = c.D / 0.0254;
    if (c.B !== 2 || GD < 0.3 || GD > 0.6 || Din > 16) {
      w.push(`Propeller outside the tested class (two blades, pitch/diameter 0.3-0.6, diameter up to 16 in; ` +
        `here ${c.B} blades, ${GD.toFixed(2)}, ${Din.toFixed(1)} in): the figure of merit is extrapolated. ` +
        'Two such cases of the paper (21 in and 29 in) were still within 5%.');
    }
    if (r.vi < 1.5 || r.vi > 8.5) {
      w.push(`Induced speed ${r.vi.toFixed(1)} m/s is outside 1.5-8.5 m/s, the range of the propeller tests: ` +
        'the tip-speed correction is extrapolated.');
    }
    if (r.Re < 2.5e4 || r.Re > 1.7e5) {
      w.push(`Reynolds number ${r.Re.toFixed(0)} at 75% radius is outside 25 000-170 000, the range of the ` +
        'propeller tests: the figure of merit is extrapolated.');
    }
    if (r.f <= 0 || r.f >= 1) w.push(`Figure of merit ${r.f.toFixed(2)} is not physical: the model is not valid here.`);
    if (c.auto.includes('cbar') || c.auto.includes('c75')) {
      w.push('Blade chords not given: estimated from the diameter (Table 1 of the paper, within 10% for the mean ' +
        'chord and 25% for the chord at 75% radius).');
    }
    if (c.auto.includes('eta_e')) {
      w.push(`Motor and ESC efficiency not given: ${c.eta_e.toFixed(2)} is assumed. It changes the battery power ` +
        'in proportion (0.56-0.88 in the cases of the paper); give it if known.');
    } else if (typeof c.eta_e === 'string' && (r.Omega < 200 || r.Omega > 1000 || r.Q > 0.15)) {
      w.push('The DJI 2212 efficiency fit is used outside its tested range (200-1000 rad/s, torque up to 0.15 Nm).');
    }
    if (r.eta_e <= 0 || r.eta_e > 1) w.push(`Electric efficiency ${r.eta_e.toFixed(2)} is not physical.`);
    if (c.T < 0 || c.T > 40) w.push(`Temperature ${c.T.toFixed(0)} degC: the battery law is extrapolated.`);
    if (given(c.T_max) && c.N * c.T_max / r.W < 2) {
      w.push(`Thrust-to-weight ratio ${(c.N * c.T_max / r.W).toFixed(2)} at take-off, below 2: little margin to ` +
        `climb and control (max thrust ${(c.T_max / 9.80665).toFixed(2)} kg per motor).`);
    }
    if (r.C0 <= 0) w.push('No weight is left for the battery.');
    return w;
  }

  /** private/at_capacity.m */
  function at_capacity(C0, c, p) {
    return hover1(c.W0 + c.chi * c.V0 * C0, Object.assign({}, c, { C0: null }), p);
  }

  /** endurance.m */
  function endurance(v, p) {
    need(v, ['m_empty', 'N', 'D', 'pitch', 'Ns', 'C0']);
    const [W, c, q] = inputs(v, p);
    const r = hover1(W, c, q);
    const I = r.Pb / c.V0;
    return { W, m_to: W / q.g0, m_batt: c.chi * c.V0 * c.C0 / q.g0, E_batt: c.V0 * c.C0, t: r.t, Pb: r.Pb,
      I, C_rate: I / c.C0, r, c, p: q, warnings: checks(r, c) };
  }

  /** sweep.m */
  function sweep(v, C0, p) {
    need(v, ['m_empty', 'N', 'D', 'pitch', 'Ns']);
    const [, c, q] = inputs(Object.assign({}, v, { C0: null }), p);
    if (!C0) C0 = linspace(0, 3 * c.W0 / (c.chi * c.V0), 301);
    const r = C0.map((x) => at_capacity(x, c, q));
    return { C0, t: r.map((x) => x.t), m_to: r.map((x) => x.W / q.g0), Pb: r.map((x) => x.Pb), c };
  }
  function linspace(a, b, n) {
    const x = [];
    for (let i = 0; i < n; i++) x.push(i === n - 1 ? b : a + (b - a) * i / (n - 1));
    return x;
  }

  /** best_weight_approx.m: closed-form estimate of the best take-off weight W [N] (Eq. 34) */
  function best_weight_approx(c, p) {
    p = p || baseline();
    const R = c.D / 2, A = Math.PI * R * R, N = c.N, GD = c.Gamma / c.D, mu = c.mu, rho = c.rho;
    const sigma = c.B * c.cbar / (Math.PI * R);
    const th = Math.atan(c.Gamma / (0.75 * Math.PI * c.D));
    const ktip = 0.25 * (1 + Math.sqrt(1 + 64 / 3 * th / (sigma * p.Cla))) / (th / 3);
    const h = p.fh;
    const f0 = GD * GD * (h[0] + h[1] * GD + h[2] * GD * GD), f1 = GD * GD * (h[3] + h[4] * GD), f2 = GD * GD * h[5];
    const q0 = 96 * mu * mu * f0 * A * N * c.W0;
    const q1 = 24 * mu * c.c75 * f1 * ktip * c.W0 * Math.sqrt(2 * rho * A * N);
    const root4 = (q4) => {
      const q2 = q4 * c.W0 - 32 * mu * mu * f0 * A * N;
      // the one positive root of q4 y^4 + q2 y^2 + q1 y + q0 (signs + + - -, Descartes):
      // P(0) = q0 > 0 and P -> -Inf, so bracket it by doubling and bisect
      const P = (y) => ((q4 * y * y + q2) * y + q1) * y + q0;
      if (!(q0 > 0 && q4 < 0)) return NaN;
      let a = 0, b = Math.sqrt(c.W0);
      while (P(b) > 0) { a = b; b *= 2; if (b > 1e8) return NaN; }
      for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (P(m) > 0) a = m; else b = m; }
      return ((a + b) / 2) ** 2;
    };
    return root4(9 * rho * c.c75 * c.c75 * f2 * ktip * ktip);
  }

  /** best_battery.m */
  function best_battery(v, p) {
    need(v, ['m_empty', 'N', 'D', 'pitch', 'Ns']);
    const [, c, q] = inputs(Object.assign({}, v, { C0: null }), p);
    const Cmax = 5 * c.W0 / (c.chi * c.V0);
    const [C] = fminbnd((x) => -at_capacity(x, c, q).t, 1e-6 * Cmax, Cmax, 1e-10 * Cmax);
    const r = at_capacity(C, c, q);
    const res = { C0: C, t: r.t, W: r.W, m_to: r.W / q.g0, m_batt: (r.W - c.W0) / q.g0, Pb: r.Pb,
      at_bound: C > 0.999 * Cmax, W_approx: best_weight_approx(c, q), r, c, p: q };
    res.sweep = sweep(v, linspace(0, Math.max(2 * C, 1e-9), 301), q);
    res.warnings = checks(r, Object.assign({}, c, { C0: C }));
    if (res.at_bound) res.warnings.push('No endurance maximum below a battery five times the empty weight.');
    return res;
  }

  /** max_battery_for_thrust.m: largest battery [Ah] with N*T_max >= TW*W; NaN without T_max, 0 if even the frame misses it */
  function max_battery_for_thrust(v, TW, p) {
    need(v, ['m_empty', 'N', 'Ns']);
    if (!given(v.T_max)) return NaN;
    const [, c] = inputs(Object.assign({}, v, { C0: null }), p);
    return Math.max(0, (c.N * c.T_max / (TW || 2) - c.W0) / (c.chi * c.V0));
  }

  /** battery_for.m */
  function battery_for(v, t_req, p) {
    need(v, ['m_empty', 'N', 'D', 'pitch', 'Ns']);
    const best = best_battery(v, p), c = best.c, q = best.p;
    const res = { t_req, best, feasible: t_req <= best.t };
    if (!res.feasible) {
      return Object.assign(res, { C0: NaN, t: NaN, m_to: NaN, m_batt: NaN, Pb: NaN,
        warnings: [`${t_req.toFixed(1)} min is beyond the best hover endurance of this frame, ` +
          `${best.t.toFixed(1)} min with ${best.C0.toFixed(2)} Ah.`] });
    }
    const C = fzero((x) => at_capacity(x, c, q).t - t_req, 1e-9 * best.C0, best.C0);
    const r = at_capacity(C, c, q);
    return Object.assign(res, { C0: C, t: r.t, W: r.W, m_to: r.W / q.g0, m_batt: (r.W - c.W0) / q.g0, Pb: r.Pb,
      r, c, warnings: checks(r, Object.assign({}, c, { C0: C })) });
  }

  /** max_payload.m */
  function max_payload(v, t_req, p) {
    need(v, ['m_empty', 'N', 'D', 'pitch', 'Ns', 'C0']);
    const [W0, c, q] = inputs(Object.assign({}, v, { m_pl: 0 }), p);
    const tW = (W) => hover1(W, c, q).t;
    const res = { t_req, feasible: tW(W0) >= t_req };
    if (!res.feasible) {
      const r = hover1(W0, c, q);
      return Object.assign(res, { m_pl: NaN, t: r.t, m_to: W0 / q.g0, Pb: r.Pb, r, c,
        warnings: [`Even without payload the hover time is ${r.t.toFixed(1)} min.`].concat(checks(r, c)) });
    }
    let Wh = 2 * W0;
    while (tW(Wh) > t_req) Wh *= 2;
    const W = fzero((x) => tW(x) - t_req, W0, Wh);
    const r = hover1(W, c, q);
    return Object.assign(res, { m_pl: (W - W0) / q.g0, t: r.t, W, m_to: W / q.g0, Pb: r.Pb, r, c,
      warnings: checks(r, c) });
  }

  /** propellers.m: Table 1 of the paper */
  const PROPELLERS = [
    ['DJI 0845', 8, 4.5, 17.6, 21], ['DJI 1038', 10, 3.8, 21.5, 18], ['DJI 1038S', 10, 3.8, 21.5, 18],
    ['DJI 1045', 10, 4.5, 22.0, 24], ['HobbyKing 1147', 11, 4.7, 25.3, 29], ['HobbyKing 1238', 12, 3.8, 28.4, 31],
    ['RC Timer 1555', 15, 5.5, 29.3, 30], ['RC Timer 1555C', 15, 5.5, 34.2, 30], ['RC Timer 1655', 16, 5.5, 33.7, 31],
  ].map(([name, D, pitch, cbar, c75]) => ({ name, D, pitch, cbar, c75 }));

  /** compare_propellers.m: rows {name, D, pitch, t, Pb, C0_best, t_best, warnings} */
  function compare_propellers(v, p) {
    need(v, ['m_empty', 'N', 'Ns']);
    return PROPELLERS.map((P) => {
      const u = Object.assign({}, v, { D: P.D, pitch: P.pitch, cbar: P.cbar, c75: P.c75 });
      let t = NaN, Pb = NaN, nw = 0;
      if (given(v.C0)) { const e = endurance(u, p); t = e.t; Pb = e.Pb; nw = e.warnings.length; }
      const b = best_battery(u, p);
      return { name: P.name, D: P.D, pitch: P.pitch, t, Pb, C0_best: b.C0, t_best: b.t,
        warnings: Math.max(nw, b.warnings.length) };
    });
  }


  /** cases.m: validation cases of the paper with the numbers it prints */
  function cases() {
    const g = 9.80665, sl = { rho: 1.225, mu: 1.789e-5, T: 15 };
    const C = [];
    const mk = (id, name, source, v, paper, measured, best) => C.push({ id, name, source, v, paper, measured, best: best || null });
    mk('MR1', 'DJI Spreading Wings S1000', 'Section 5.1.1, manufacturer data',
      Object.assign({}, sl, { m_to: 9.5, N: 8, D: 15, pitch: 5.2, cbar: 17.5, c75: 19, psi: 8, phi: 3, P_av: 5, eta_e: 0.68 }),
      { T: 11.78, vi: 6.49, Pid: 76.5, sigma: 0.0586, theta75: 0.1461, Vtip_BET: 135.85, ktip: 20.92, Vtip: 57.75,
        Omega: 303.2, V75: 43.80, Re: 56980, f: 0.605, f0: 0.4329, f1: 3.726e-6, f2: -1.241e-11,
        Psh: 126.4, Ph: 1010.9, Q: 0.417, Pb: 1492.3 }, { Pb: 1500 });
    mk('MR2', 'DJI AGRAS MG-1P', 'Section 5.1.2, manufacturer data',
      Object.assign({}, sl, { m_to: 22.5, N: 8, D: 21, pitch: 7, cbar: 29, c75: 21, psi: 0, phi: 3, P_av: 62, eta_e: 0.81 }),
      { Psh: 309.0, f: 0.635, Q: 1.16, Pb: 3114.3 }, { Pb: 3250 });
    mk('MR3', 'DJI Phantom 4 V2.0', 'Section 5.1.3, data of Biczyski et al. 2020',
      Object.assign({}, sl, { m_to: 1.375, N: 4, D: 9, pitch: 4.5, cbar: 19, c75: 22, psi: 8, phi: 3, P_av: 5, eta_e: 0.79 }),
      { Omega: 554.8, f: 0.644, Psh: 30.8, Q: 0.056, Pb: 160.5 }, { Pb: 161, Omega: 5600 * Math.PI / 30, Psh: 31, Q: 0.05 });
    mk('MR4', 'DJI Spreading Wings S800 EVO', 'Section 5.1.4, flight test UNIBO',
      { m_to: 6.509, N: 6, D: 15, pitch: 5.2, cbar: 17.5, c75: 19, psi: 8, phi: 3, P_av: 5, eta_e: 0.85, rho: 1.1904, mu: 1.789e-5, T: 15 },
      { Psh: 113.4, Q: 0.39, f: 0.597, Pb: 833.4 }, { Pb: 828.2 });
    mk('MR5', 'UNIBO MDV-X4', 'Section 5.2.1, flight test UNIBO',
      { m_empty: 4.245, m_to: 9.263, N: 4, D: 29, pitch: 9.5, cbar: 57, c75: 55, P_av: 5, eta_e: 0.88, rho: 1.1644,
        mu: 1.822e-5, T: 22, Ns: 6, C0: 44, K: 0.8, delta: 25.07, eps: -1.011, beta: 0.9675 },
      { Omega: 171.4, Psh: 154.4, f: 0.7, Re: 154853, Pb: 707.1, t: 61.3 }, { Pb: 703.7, t: 60.4 });
    const f550 = { N: 6, P_av: 5, eta_e: 'dji2212', rho: 1.1401, mu: 1.841e-5, T: 26, Ns: 4, C0: 9, K: 0.6, chi: 0.0596,
      delta: 17.93, eps: -1.025, beta: 0.9632 };
    const prop1 = { D: 8, pitch: 4.5, cbar: 17.6, c75: 21 }, prop4 = { D: 10, pitch: 4.5, cbar: 22.0, c75: 24 };
    [['MR6', 18.51, prop1, [0.683, 0.646, 468.2, 10.03], [459.3, 9.83], [42.73, 27.46, 14.24, NaN]],
      ['MR7', 13.24, prop1, [0.676, 0.625, 351.4, 13.45], [352.3, 13.05], [35.57, 25.33, 17.69, NaN]],
      ['MR8', 18.86, prop4, [0.668, 0.584, 432.2, 10.88], [426.0, 10.77], [48.14, 33.74, 17.20, 54.36]],
      ['MR9', 13.59, prop4, [0.654, 0.557, 334.5, 14.15], [342.2, 14.13], [40.82, 31.45, 20.50, 41.96]],
    ].forEach(([id, W0, pr, e, m, b]) => mk(id, `DJI F550, propeller ${pr.D === 10 ? 4 : 1}, W0 = ${W0.toFixed(2)} N`,
      'Section 5.2.2, flight test UNIBO', Object.assign({}, f550, pr, { m_empty: W0 / g }),
      { f: e[0], eta_e: e[1], Pb: e[2], t: e[3] }, { Pb: m[0], t: m[1] },
      { W: b[0], C0: b[1], t: b[2], W_approx: b[3] }));
    return C;
  }

  return {
    baseline, cases, battery_law, flight_time, efficiency, hover, inputs, checks, endurance, sweep,
    best_battery, battery_for, max_battery_for_thrust, max_payload, best_weight_approx, compare_propellers, PROPELLERS,
    _util: { map, linspace },
  };
});
