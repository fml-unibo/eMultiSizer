// Equivalence of src/multisizer.js with the MATLAB reference package +multisizer
// (repository "multisizer"; the fixtures are its results, written by
// tests/make_fixtures.m there into test/multirotor_fixtures.json here).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ms = require('../src/multisizer.js');

const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'multirotor_fixtures.json'), 'utf8'));
const RTOL = 1e-3;
let worst = { err: 0, where: '' };
const list = (x) => (Array.isArray(x) ? x : [x]);

function close(js, ml, where) {
  if (typeof ml === 'boolean' || typeof ml === 'string') { assert.equal(js, ml, where); return; }
  if (Array.isArray(ml)) {
    assert.equal(js.length, ml.length, where + ': length');
    ml.forEach((x, i) => close(js[i], x, `${where}[${i}]`));
    return;
  }
  if (ml === null) { assert.ok(Number.isNaN(js), `${where}: expected NaN, got ${js}`); return; }
  const err = Math.abs(js - ml), rel = err / Math.max(Math.abs(ml), 1e-300);
  if (err > 1e-12 && rel > worst.err) worst = { err: rel, where };
  assert.ok(err <= 1e-12 || rel <= RTOL, `${where}: JS ${js} vs MATLAB ${ml} (rel ${rel.toExponential(2)})`);
}

test('hover: every output of the MATLAB function, all cases', () => {
  for (const h of list(F.hover)) {
    const [W, c, p] = ms.inputs(h.v);
    close(W, h.W, h.id + '.W');
    const r = ms.hover(W, c, p);
    for (const k of Object.keys(h.r)) close(r[k], h.r[k], `${h.id}.${k}`);
    assert.deepEqual(ms.checks(r, c), list(h.warnings).filter((x) => x !== null), h.id + ' warnings');
  }
});

test('queries: endurance, best battery, battery for a time, payload, sweep, propellers', () => {
  for (const q of list(F.queries)) {
    const e = ms.endurance(q.v);
    for (const k of ['t', 'Pb', 'm_to', 'm_batt', 'E_batt', 'I', 'C_rate']) close(e[k], q.endurance[k], `${q.id}.endurance.${k}`);
    assert.deepEqual(e.warnings, list(q.endurance.warnings), q.id + ' endurance warnings');
    const b = ms.best_battery(q.v);
    for (const k of Object.keys(q.best)) close(b[k], q.best[k], `${q.id}.best.${k}`);
    const f = ms.battery_for(q.v, q.battery_for.t_req);
    for (const k of ['C0', 't', 'm_to']) close(f[k], q.battery_for[k], `${q.id}.battery_for.${k}`);
    assert.equal(ms.battery_for(q.v, q.battery_none.t_req).feasible, q.battery_none.feasible);
    const m = ms.max_payload(q.v, q.max_payload.t_req);
    for (const k of ['m_pl', 't', 'm_to']) close(m[k], q.max_payload[k], `${q.id}.max_payload.${k}`);
    const s = ms.sweep(q.v);
    close(s.C0, q.sweep.C0, q.id + '.sweep.C0'); close(s.t, q.sweep.t, q.id + '.sweep.t');
    const T = ms.compare_propellers(q.v);
    for (const k of ['t', 'C0_best', 't_best']) close(T.map((r) => r[k]), q.compare[k], `${q.id}.compare.${k}`);
    close(ms.max_battery_for_thrust(q.v), q.thrust.C0, q.id + '.thrust.C0');
  }
});

test('cases: the same inputs as cases.m', () => {
  const C = ms.cases();
  for (const h of list(F.hover).filter((x) => x.id !== 'AUTO')) {
    const c = C.find((x) => x.id === h.id);
    assert.ok(c, h.id);
    for (const k of Object.keys(h.v)) close(c.v[k], h.v[k], `${h.id}.v.${k}`);
    assert.deepEqual(Object.keys(c.v).sort(), Object.keys(h.v).sort(), h.id + ' fields');
  }
});

test('largest difference from MATLAB', () => {
  console.log(`  multisizer: largest relative difference ${worst.err.toExponential(2)} (${worst.where})`);
});

test('battery law only for 1S-6S: 4S unchanged, 12S refused', () => {
  const v = { m_empty: 1.9, N: 6, D: 10, pitch: 4.5, C0: 9, K: 0.8, P_av: 5, T: 20 };
  assert.equal(ms.endurance(Object.assign({}, v, { Ns: 4 })).t.toFixed(1), '18.0');
  for (const Ns of [0, 7, 12, 4.5]) {
    assert.throws(() => ms.endurance(Object.assign({}, v, { Ns })), /1 to 6 cells/, `Ns = ${Ns}`);
  }
  assert.doesNotThrow(() => ms.battery_law(1, 20));
  assert.doesNotThrow(() => ms.battery_law(6, 20));
});

test('near-optimal battery: 90% of the longest hover on the default frame', () => {
  const v = { m_empty: 1.9, N: 6, D: 10, pitch: 4.5, Ns: 4, K: 0.8, P_av: 5, T: 20 };
  const best = ms.best_battery(v);
  assert.equal(ms.battery_for(v, 0.9 * best.t).C0.toFixed(1), '18.5');
});
