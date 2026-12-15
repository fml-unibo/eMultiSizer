# eMultiSizer

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25235148.svg)](https://doi.org/10.5281/zenodo.25235148)

**Designing an electric drone? Find out how long it will hover, how much it can carry and which battery to fit, before you build it.**

eMultiSizer gives the hover time, maximum payload, lightest battery for a required flight time and battery of longest endurance of a battery-powered multirotor, in your browser, free and open source. By the Flight Mechanics Laboratory, University of Bologna.

**Try it: <https://fml-unibo.github.io/eMultiSizer/>**. Your feedback is very welcome: [open an issue](https://github.com/fml-unibo/eMultiSizer/issues).

![eMultiSizer: hover time against battery capacity, comparison with a reference, the propellers of the paper, power and mass breakdown, best battery](docs/demo.gif)

## What it answers

Pick a question. The form shows only the fields it needs and the results update as you type.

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

de Angelis E. L., Giulietti F., Rossetti G., Bellani G., *Performance analysis and optimal sizing
of electric multirotors*, Aerospace Science and Technology 118 (2021) 107057,
<https://doi.org/10.1016/j.ast.2021.107057>.

If the software itself had a part in your work (results computed or reproduced with it, its code
reused or extended), please cite it as well:

Costantini E., *eMultiSizer: an open-source tool for the optimal sizing of electric multirotors*,
software, Flight Mechanics Laboratory, University of Bologna, 2026, <https://doi.org/10.5281/zenodo.25235148>.

```bibtex
@misc{Costantini2026eMultiSizer,
  author = {Costantini, Elia},
  title  = {{eMultiSizer}: an open-source tool for the optimal sizing of electric multirotors},
  note   = {Software, Flight Mechanics Laboratory, University of Bologna},
  year   = {2026},
  url    = {https://doi.org/10.5281/zenodo.25235148},
  doi    = {10.5281/zenodo.25235148}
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
