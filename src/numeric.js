/*
 * numeric.js - numerical helpers that give the same results as MATLAB:
 * fminbnd (Brent's bounded minimiser, after the procedure fmin of Forsythe,
 * Malcolm and Moler, Computer Methods for Mathematical Computations, 1977),
 * fzero on a bracket (Brent-Dekker), linspace, and the "empty field" helpers
 * given/opt. Tested against MATLAB through test/multisizer.test.js.
 * Classic <script> (global `EMS_NUMERIC`) and CommonJS module.
 */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.EMS_NUMERIC = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EPS = 2.220446049250313e-16;

  // ------------------------------------------------------------------ helpers
  function given(x) {
    return x !== undefined && x !== null && x !== '' && !(Array.isArray(x) && x.length === 0);
  }
  /** opt(s, name, default): s[name] if present and not empty, else default (private/opt.m) */
  function opt(s, name, dflt) {
    return s && given(s[name]) ? s[name] : dflt;
  }
  function need(v, fields) {
    for (const f of fields) {
      if (!given(v[f])) throw new Error('Missing input: ' + f + '.');
    }
  }
  /** MATLAB colon a:d:b (same rounding scheme: first half from a, second half from b) */
  function colon(a, d, b) {
    const n = Math.floor((b - a) / d + 1e-10);
    let end = a + n * d;
    if (Math.abs(end - b) < 1e-10 * Math.max(1, Math.abs(b))) end = b;
    const out = new Array(n + 1);
    const half = Math.floor(n / 2);
    for (let k = 0; k <= n; k++) out[k] = k <= half ? a + k * d : end - (n - k) * d;
    return out;
  }
  /** MATLAB linspace(a, b, n) */
  function linspace(a, b, n) {
    const out = new Array(n);
    const n1 = n - 1;
    for (let k = 0; k < n; k++) out[k] = a + k * (b - a) / n1;
    out[n1] = b;
    return out;
  }
  /** [max, index] with the first index on ties, as MATLAB max */
  function argmax(a) {
    let m = -Infinity, i = -1;
    for (let k = 0; k < a.length; k++) {
      if (a[k] > m || (i < 0 && !Number.isNaN(a[k]))) { m = a[k]; i = k; }
    }
    return [m, i];
  }
  const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

  /**
   * fminbnd(f, ax, bx, tolX): bounded scalar minimiser (Brent's golden section
   * and parabolic interpolation, as fmin of Forsythe, Malcolm and Moler), with
   * the defaults of MATLAB's fminbnd, so that the two give the same minimum.
   */
  function fminbnd(f, ax, bx, tolX) {
    const tol = tolX === undefined ? 1e-4 : tolX;
    const maxfun = 500, maxiter = 500;
    const seps = Math.sqrt(EPS);
    const c = 0.5 * (3.0 - Math.sqrt(5.0));
    let a = ax, b = bx;
    let v = a + c * (b - a), w = v, xf = v;
    let d = 0.0, e = 0.0;
    let x = xf;
    let fx = f(x), funccount = 1, iter = 0;
    let fv = fx, fw = fx;
    let xm = 0.5 * (a + b);
    let tol1 = seps * Math.abs(xf) + tol / 3.0;
    let tol2 = 2.0 * tol1;
    while (Math.abs(xf - xm) > (tol2 - 0.5 * (b - a))) {
      let gs = true;
      if (Math.abs(e) > tol1) {
        gs = false;
        let r = (xf - w) * (fx - fv);
        let q = (xf - v) * (fx - fw);
        let p = (xf - v) * q - (xf - w) * r;
        q = 2.0 * (q - r);
        if (q > 0.0) p = -p;
        q = Math.abs(q);
        r = e; e = d;
        if (Math.abs(p) < Math.abs(0.5 * q * r) && p > q * (a - xf) && p < q * (b - xf)) {
          d = p / q;
          x = xf + d;
          if ((x - a) < tol2 || (b - x) < tol2) {
            const si = sign(xm - xf) + ((xm - xf) === 0 ? 1 : 0);
            d = tol1 * si;
          }
        } else {
          gs = true;
        }
      }
      if (gs) {
        e = xf >= xm ? a - xf : b - xf;
        d = c * e;
      }
      const si = sign(d) + (d === 0 ? 1 : 0);
      x = xf + si * Math.max(Math.abs(d), tol1);
      const fu = f(x);
      funccount++; iter++;
      if (fu <= fx) {
        if (x >= xf) a = xf; else b = xf;
        v = w; fv = fw;
        w = xf; fw = fx;
        xf = x; fx = fu;
      } else {
        if (x < xf) a = x; else b = x;
        if (fu <= fw || w === xf) {
          v = w; fv = fw;
          w = x; fw = fu;
        } else if (fu <= fv || v === xf || v === w) {
          v = x; fv = fu;
        }
      }
      xm = 0.5 * (a + b);
      tol1 = seps * Math.abs(xf) + tol / 3.0;
      tol2 = 2.0 * tol1;
      if (funccount >= maxfun || iter >= maxiter) break;
    }
    return [xf, fx];
  }

  /** fzero(f, [a b]) on a bracket: Brent-Dekker zero finder (Brent 1973) with tolerance eps, the default of MATLAB fzero */
  function fzero(f, a, b) {
    let fa = f(a), fb = f(b);
    if (fa === 0) return a;
    if (fb === 0) return b;
    if (sign(fa) === sign(fb)) throw new Error('fzero: the interval does not bracket a zero.');
    let c = a, fc = fa, d = b - a, e = d;
    for (let it = 0; it < 1000; it++) {
      if (sign(fb) === sign(fc)) { c = a; fc = fa; d = b - a; e = d; }
      if (Math.abs(fc) < Math.abs(fb)) {
        a = b; b = c; c = a;
        fa = fb; fb = fc; fc = fa;
      }
      const m = 0.5 * (c - b);
      const toler = 2.0 * EPS * Math.max(Math.abs(b), 1.0);
      if (Math.abs(m) <= toler || fb === 0.0) break;
      if (Math.abs(e) < toler || Math.abs(fa) <= Math.abs(fb)) {
        d = m; e = m;                                  // bisection
      } else {
        let s = fb / fa, p, q, r;
        if (a === c) {                                 // linear interpolation
          p = 2.0 * m * s; q = 1.0 - s;
        } else {                                       // inverse quadratic interpolation
          q = fa / fc; r = fb / fc;
          p = s * (2.0 * m * q * (q - r) - (b - a) * (r - 1.0));
          q = (q - 1.0) * (r - 1.0) * (s - 1.0);
        }
        if (p > 0) q = -q; else p = -p;
        if (2.0 * p < 3.0 * m * q - Math.abs(toler * q) && p < Math.abs(0.5 * e * q)) {
          e = d; d = p / q;
        } else {
          d = m; e = m;
        }
      }
      a = b; fa = fb;
      if (Math.abs(d) > toler) b = b + d;
      else if (b > c) b = b - toler;
      else b = b + toler;
      fb = f(b);
    }
    return b;
  }

  return { fminbnd, fzero, linspace, colon, argmax, opt, given, need };
});
