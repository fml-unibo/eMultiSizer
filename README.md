# eMultiSizer

Hover endurance, maximum payload and best battery of battery-powered multirotors, directly in
your browser, no installation required. Provided by the Flight Mechanics Laboratory, University
of Bologna, CIRI Aerospace, Forlì.

**Open it: <https://fml-unibo.github.io/eMultiSizer/>** (works offline once opened, and on the phone).

![eMultiSizer: hover time against battery capacity, comparison with a reference, the propellers of the paper, power and mass breakdown, best battery](docs/demo.gif)

## What it answers

Pick a question; the form shows only the fields it needs, and the results update as you type.

| Question | You give | You get |
|---|---|---|
| Hover time of my multirotor | empty mass, rotors, propeller, battery | hover endurance |
| Maximum payload | the same, and the required time | heaviest payload |
| Lightest battery | empty mass, rotors, propeller, cells, required time | smallest battery |
| Best battery | empty mass, rotors, propeller, cells | battery of the longest hover |

Fields left empty (*auto*) get the defaults of the model, with a warning: the blade chords from
the diameter, the motor and ESC efficiency 0.75. Each result comes with a chart, where the battery
power goes, the propellers of the paper on the same frame, and the validity warnings.

## Scope

Hover only, planar multirotors with two-bladed propellers of the class tested in the paper
(pitch/diameter 0.3-0.6, diameter up to 16 in), LiPo batteries; the motor and ESC are not checked.
On the nine multirotors of the paper (1.4-22.5 kg) the battery power is within 5% of the
measurements and the hover time within 3%: see the **Validation** page.

## Citation

If you use eMultiSizer or its results, please cite the paper:

E. L. de Angelis, F. Giulietti, G. Rossetti, G. Bellani, *Performance analysis and optimal sizing
of electric multirotors*, Aerospace Science and Technology 118 (2021) 107057,
<https://doi.org/10.1016/j.ast.2021.107057>.

If the software itself had a part in your work (results computed or reproduced with it, its code
reused or extended), please cite it as well:

E. Costantini, *eMultiSizer: an open-source tool for the optimal sizing of electric multirotors*,
software, version 0.1.0, Flight Mechanics Laboratory, University of Bologna, 2026,
<https://github.com/fml-unibo/eMultiSizer>.

```bibtex
@misc{Costantini2026eMultiSizer,
  author = {Costantini, Elia},
  title  = {{eMultiSizer}: an open-source tool for the optimal sizing of electric multirotors},
  note   = {Software, version 0.1.0, Flight Mechanics Laboratory, University of Bologna},
  year   = {2026},
  url    = {https://github.com/fml-unibo/eMultiSizer}
}
```

The BibTeX of the paper is on the **Cite** page; both citations are also in
[`CITATION.cff`](CITATION.cff) (on GitHub: "Cite this repository").

## License

Code: [BSD-3-Clause](LICENSE). The logo of the Flight Mechanics Laboratory and the names "Flight
Mechanics Laboratory" and "eMultiSizer" are excluded ([`assets/NOTICE.md`](assets/NOTICE.md)).

## Development

A static site: plain HTML, CSS and JavaScript, no build step and no dependencies. To run it
locally, serve the folder (`python3 -m http.server 8000`) and open <http://localhost:8000>.
The tests need Node.js 18 or later: `npm test`. The model is in `src/multisizer.js`; its tests
compare it with the results of the reference implementation in `test/multirotor_fixtures.json`.
