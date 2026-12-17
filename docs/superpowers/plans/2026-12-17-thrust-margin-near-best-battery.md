# Thrust margin and near-optimal battery: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An optional maximum thrust per motor with a thrust-to-weight check, and the smallest battery that gives 90% of the longest hover shown as advice, without changing the four questions.

**Architecture:** The model change (input `T_max`, warning, `max_battery_for_thrust`) goes first into the MATLAB reference (`/home/elia/code/multisizer`, package `+multisizer`), then into the JS port (`src/multisizer.js`), checked against regenerated MATLAB fixtures. The page (`index.html`, `src/app.js`) only adds a field, chart marks and sentences; the near-optimal battery reuses `battery_for(v, 0.9*best.t)`.

**Tech Stack:** MATLAB (matlab.unittest), plain JS (node:test), static HTML.

**Spec:** `docs/superpowers/specs/2026-12-17-thrust-margin-near-best-battery-design.md`

## Global Constraints

- Thrust-to-weight threshold: **2**. Near-optimal fraction: **0.9** of the longest hover.
- `T_max` input unit: **kg per motor** (static thrust at full throttle); internal `c.T_max` in **N** (`T_max * g0`).
- Thrust-to-weight ratio = `N * T_max / W` (W take-off weight, N), as in the spec.
- Warning text (exact, both languages of the code): `Thrust-to-weight ratio %.2f at take-off, below 2: little margin to climb and control (max thrust %.2f kg per motor).`
- Every JS function mirrors the MATLAB function of the same name (file header of `src/multisizer.js`).
- Existing fixture values must not change for cases without `T_max`.
- Page copy in English; label "Empty mass" becomes "Empty mass (no battery)".

## Review Focus

1. `T_max` so low that even the empty frame has T/W < 2: `max_battery_for_thrust` returns 0, the page says the frame misses the margin without battery (no vertical line at 0 Ah drawn as a "limit").
2. `T_max` left empty: no warning, no row, no line; the URL and CSV simply omit it.
3. Question 3 with the required time not reachable: the 90% advice still uses the best battery, the page does not throw.
4. Best battery at the search bound (`at_bound`, no maximum): no 90% advice (it would be meaningless).
5. Question 2 (payload) with `T_max`: the warning appears through `checks`, nothing else changes.

---

### Task 1: MATLAB reference: T_max, thrust warning, max_battery_for_thrust

**Files (repository `/home/elia/code/multisizer`):**
- Modify: `+multisizer/inputs.m` (doc line + `c.T_max`)
- Modify: `+multisizer/checks.m` (warning)
- Create: `+multisizer/max_battery_for_thrust.m`
- Test: `tests/test_multisizer.m`

**Interfaces:**
- Produces: `v.T_max` [kg/motor] optional; `c.T_max` [N] (`[]` when not given); `C0 = multisizer.max_battery_for_thrust(v, TW)` [Ah], `TW` default 2; `NaN` without `T_max`; `0` when `N*T_max < TW*W0`. Requires `m_empty, N, Ns` (error id `multisizer:input` as `need` does).

- [ ] **Step 1: Write the failing test** `thrust_margin` in `tests/test_multisizer.m`:

```matlab
function thrust_margin(tc)
    v = tc.C(tc.idx('MR6')).v;                 % F550, 4S 9 Ah
    W = multisizer.endurance(v).m_to*9.80665;
    v.T_max = 1.9*W/(v.N*9.80665);              % T/W = 1.9
    tc.verifyTrue(any(contains(multisizer.endurance(v).warnings, 'Thrust-to-weight ratio 1.90')));
    v.T_max = 2.1*W/(v.N*9.80665);              % T/W = 2.1: no warning
    tc.verifyFalse(any(contains(multisizer.endurance(v).warnings, 'Thrust-to-weight')));
    C = multisizer.max_battery_for_thrust(v);    % at C, N*T_max = 2*W
    u = v; u.C0 = C;
    tc.verifyEqual(v.N*v.T_max*9.80665/(multisizer.endurance(u).m_to*9.80665), 2, 'RelTol', 1e-12);
    u = v; u.T_max = 0.1;
    tc.verifyEqual(multisizer.max_battery_for_thrust(u), 0);
    tc.verifyTrue(isnan(multisizer.max_battery_for_thrust(rmfield(v, 'T_max'))));
end
```

- [ ] **Step 2: Run it to make sure it fails**
Run (MATLAB, folder `/home/elia/code/multisizer`): `runtests('tests/test_multisizer.m', 'ProcedureName', 'thrust_margin')`
Expected: FAIL (undefined `max_battery_for_thrust` / no warning).

- [ ] **Step 3: Implement**
  - `inputs.m`: `c.T_max = opt(v, 'T_max', [])*g;` (empty stays empty) and a doc line `T_max [kg] maximum static thrust per motor (none)`.
  - `checks.m`: after the temperature check, if `isfield(c,'T_max') && ~isempty(c.T_max)` and `c.N*c.T_max/r.W < 2`, add the warning of the Global Constraints with `c.N*c.T_max/r.W` and `c.T_max/9.80665`. (`r.W` is the hover weight.)
  - `max_battery_for_thrust.m`: closed form `W = N*T_max/TW`, `C0 = max(0, (W - W0)/(chi*V0))` via `multisizer.inputs` with `C0` removed.

- [ ] **Step 4: Run the whole suite** `runtests('tests/test_multisizer.m')` → all pass (13 tests).

- [ ] **Step 5: Commit** (multisizer repo): `git add +multisizer tests && git commit -m "Thrust margin: optional T_max, warning below T/W 2, max_battery_for_thrust"`

### Task 2: Fixtures and JS port

**Files:**
- Modify: `/home/elia/code/multisizer/tests/make_fixtures.m`
- Regenerate: `test/multirotor_fixtures.json`
- Modify: `src/multisizer.js` (`inputs`, `checks`, new `max_battery_for_thrust`, export)
- Test: `test/multisizer.test.js`

**Interfaces:**
- Consumes: Task 1 names and behaviour.
- Produces: `ms.max_battery_for_thrust(v, TW = 2) -> number` (Ah; NaN, 0 as in Task 1); `c.T_max` [N] or `null`.

- [ ] **Step 1: Fixtures.** In `make_fixtures.m` add `'T_max', 1.5` to the AUTO case (T/W ≈ 1.8, warning fires; thrust limit ≈ 1.1 Ah) and to each query struct `'thrust', struct('C0', multisizer.max_battery_for_thrust(v, 2, p))`. Regenerate: `make_fixtures('/home/elia/code/eMultiSizer/test/multirotor_fixtures.json')`. Check with `git diff --stat` that only AUTO entries and the new `thrust` fields changed.

- [ ] **Step 2: Failing JS test.** In the queries loop of `test/multisizer.test.js` add
  `close(ms.max_battery_for_thrust(q.v), q.thrust.C0, q.id + '.thrust.C0');`
  and a new test `near-optimal battery: 90% of the longest hover on the default frame`:
  `v = { m_empty: 1.9, N: 6, D: 10, pitch: 4.5, Ns: 4, K: 0.8, P_av: 5, T: 20 }`; `best = ms.best_battery(v)`; `assert.equal(ms.battery_for(v, 0.9 * best.t).C0.toFixed(1), '18.5')`.

- [ ] **Step 3: Run** `npm test` → FAIL (AUTO hover warnings differ; `max_battery_for_thrust` not a function).

- [ ] **Step 4: Implement** in `src/multisizer.js`, mirroring MATLAB: `c.T_max = given(v.T_max) ? v.T_max * g : null;` in `inputs`; the warning in `checks` (same text, `toFixed(2)`); `max_battery_for_thrust(v, TW, p)` with the `need` fields of Task 1; add it to the returned object.

- [ ] **Step 5: Run** `npm test` → all pass.

- [ ] **Step 6: Commit** (eMultiSizer): `git add src/multisizer.js test && git commit -m "Thrust margin in the JS port, against the MATLAB fixtures"`

### Task 3: Page

**Files:**
- Modify: `index.html` (field, label)
- Modify: `src/app.js` (`FIELDS`, `FRAME`, `LABELS`, `UNITS`, positive check, `capacityChart`, `showEndurance`, `showBattery`, `showBest`)

**Interfaces:**
- Consumes: `ms.max_battery_for_thrust`, `ms.battery_for`, `ms.best_battery`.
- Produces: input id `T_max` (in the URL state and CSV through `FIELDS`/`USE`).

- [ ] **Step 1: Field.** After the efficiency field in the Multirotor fieldset: `id="T_max"`, `data-f="T_max"`, label "Max thrust per motor", unit `kg`, placeholder `none`, tooltip: "Static thrust of one motor with this propeller at full throttle, from the motor data sheet at this battery voltage. Given: the thrust-to-weight ratio is checked (at least 2)." Label "Empty mass" → "Empty mass (no battery)" in `index.html` and `LABELS`.

- [ ] **Step 2: app.js inputs.** Add `T_max` to `FIELDS`, `FRAME` (after `eta_e`), `LABELS` ('Max thrust per motor'), `UNITS` ('kg'), and to the "must be positive" list.

- [ ] **Step 3: One helper** `advice(v, best)` in app.js returning `{ near, Cthr }`: `near = best.at_bound ? null : ms.battery_for(v, 0.9 * best.t)`, `Cthr = ms.max_battery_for_thrust(v)` (NaN without T_max). Used by the three views below.

- [ ] **Step 4: Chart.** In q1, q3, q4 add a marker `{ shape: 'dot', label: '90% of best', note: '<t> min, <C> Ah' }` at `near` (when not null), and, when `Cthr > 0` and inside the x range, `vlines: [{ x: Cthr, label: 'T/W = 2' }]` (extend `capacityChart(v, Cmax, markers, hlines, vlines)`).

- [ ] **Step 5: Sentences and rows.**
  - Headline q1 and q3 (feasible and not): append "X Ah (Y kg) already give 90% of the longest hover." (q4 already has it; keep its wording).
  - When `Cthr` is finite: if `Cthr === 0`, append "Even without battery the thrust-to-weight ratio is below 2."; else if the best or the 90% battery exceeds `Cthr`, append "Above Z Ah the thrust-to-weight ratio falls below 2."
  - Details of q1, q3, q4: row `['90% of the longest hover with [Ah]', near.C0]` (when `near`), and `['Thrust-to-weight ratio [-]', N*T_max/W]` of the shown point (when T_max given).

- [ ] **Step 6: Verify in the page** (local server, `python3 -m http.server`): defaults, q1 → marker "90% of best" at 18.5 Ah, headline sentence; set T_max 0.8 → warning, line near the reported Ah; T_max 0.2 → "Even without battery…", no line; q3 with 40 min (not reachable) → no error; q2 with T_max 0.8 → warning only. `npm test` still passes.

- [ ] **Step 7: Commit** (eMultiSizer): `git add index.html src/app.js && git commit -m "Page: 90% battery advice, max thrust per motor and thrust-to-weight check"`
