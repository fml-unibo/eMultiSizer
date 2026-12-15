/*
 * config.js - names, version and links of eMultiSizer. Edit here, nowhere else.
 */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.EMS_CONFIG = lib;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    APP_NAME: 'eMultiSizer',
    LICENSE: 'BSD-3-Clause',
    VERSION: '0.1.0',

    LAB: {
      name: 'Flight Mechanics Laboratory',
      affiliation: 'University of Bologna, CIRI Aerospace, Forlì',
      logo: 'assets/logo_lab.svg',
      // the logo opens the page of the laboratory, with all its tools
      url: 'https://fml-unibo.github.io/',
    },

    PAPER: {
      authors: 'E. L. de Angelis, F. Giulietti, G. Rossetti, G. Bellani',
      // full names, for BibTeX
      bibAuthors: ['de Angelis, Emanuele Luigi', 'Giulietti, Fabrizio', 'Rossetti, Gianluca', 'Bellani, Gabriele'],
      short: 'de Angelis et al.',
      title: 'Performance analysis and optimal sizing of electric multirotors',
      journal: 'Aerospace Science and Technology',
      volume: 118,
      pages: '107057',
      year: 2021,
      DOI: '10.1016/j.ast.2021.107057',
    },

    // the software itself (its citation on the Cite page; keep in step with CITATION.cff)
    SOFTWARE: {
      authors: 'E. Costantini',
      bibAuthors: ['Costantini, Elia'],
      title: 'eMultiSizer: an open-source tool for the optimal sizing of electric multirotors',
      year: 2026,
      // DOI of the release on Zenodo, once there is one (e.g. '10.5281/zenodo.1234567')
      DOI: null,
    },

    // repository of eMultiSizer (with TODO or OWNER here the footer shows no link)
    REPO_URL: 'https://github.com/fml-unibo/eMultiSizer',
  };
});
