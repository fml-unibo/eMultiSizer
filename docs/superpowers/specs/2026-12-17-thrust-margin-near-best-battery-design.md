# Thrust margin and near-optimal battery: design

## Why

First user feedback (ArduPilot forum, 2026-12-17): on a 16x5.4 / 6S quad the
site suggests a 33 Ah battery as "best"; the user says the quad would struggle
to lift it. The model is hover-only: it never checks that the motors still have
a thrust margin, and the endurance maximum is flat, so the "best battery" is
much heavier than a sensible one. Fix this as advice, without reshaping the
page (the author's choice: no new "best design" question, no Pareto chart).

## Goals

1. **Near-optimal battery.** Wherever the capacity chart shows the best battery
   (questions 1, 3, 4), show also the smallest battery that gives 90% of the
   longest hover, as a marker and as one line of advice.
2. **Thrust margin.** A new optional input, maximum static thrust per motor.
   When given: the thrust-to-weight ratio at take-off is reported, a warning
   fires below 2, and the advice names the largest battery that keeps it at 2.

## Non-goals

- No new question, no Pareto front, no change to how the best battery is computed.
- No motor or ESC model: the maximum thrust is a datum of the user.

## Approaches

- **A: advice on the existing results (chosen).** A marker and a line on the
  existing chart and headline; one optional field. Smallest change, matches
  "a suggestion, not a new tool".
- B: a "best design" question as in eHeliSizer (knee of hover time against
  relative thrust margin W0/W). Rejected by the author: too large a change now.
- C: a hard thrust constraint inside the battery optimum. Rejected: it changes
  the model's answer, while the paper's optimum is the reference to keep.

## Design

**90%, not 95%.** The best-battery question already says "90% of it with X Ah";
the same figure everywhere. Default frame (4S, 1.9 kg): best 38.2 Ah, 27.1 min,
5.34 kg; 90% at 18.5 Ah, 24.4 min, 3.57 kg.

**Library (MATLAB reference and JS port, same names):**
- `inputs`: optional `T_max` [kg per motor] (static thrust at full throttle,
  from the motor data). Stored as `c.T_max` [N].
- `checks`: if `T_max` is given and `N * T_max / W < 2`, warning
  "Thrust-to-weight ratio X at take-off, below 2: little margin to climb and
  control (max thrust Y kg per motor)." Existing fixtures do not change (they
  have no T_max).
- `max_battery_for_thrust(v, TW = 2)`: the capacity at which
  `N * T_max = TW * W` (closed form: W = N T_max / TW, C0 = (W - W0)/(chi V0));
  NaN without T_max, 0 when the empty frame already misses it.
- The near-optimal battery is `battery_for(v, 0.9 * best.t)`: no new function.

**Page:**
- Field "Max thrust per motor" [kg], optional, in the multirotor group next to
  the efficiency, tooltip: from the motor data sheet with this propeller and
  battery voltage; enables the thrust check.
- Capacity chart (q1, q3, q4): marker "90% of best" (triangle or diamond),
  note "X min, Y Ah". If T_max is given and the thrust limit falls inside the
  chart, a vertical line "T/W = 2".
- Headline q1 and q3: one extra sentence, as q4 already has:
  "Y Ah (Z kg) already give 90% of the longest hover." With T_max, and the
  best or the 90% battery beyond the thrust limit: "Above W Ah the
  thrust-to-weight ratio falls below 2."
- Details: rows "Thrust-to-weight ratio [-]" (when T_max given) and
  "90% of the longest hover with [Ah]".
- Label "Empty mass" becomes "Empty mass (no battery)" (the forum user put the
  take-off mass there).

**Tests:** JS against MATLAB fixtures for the new check and
`max_battery_for_thrust`; a JS test that the default frame gives 18.5 Ah for
90%; MATLAB tests for the warning and the closed form.

## Left to the builder

Marker shape and colour, exact wording of tooltips, placement of the rows in
the details; fixture regeneration through `tests/make_fixtures.m`.
