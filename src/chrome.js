/*
 * chrome.js - header band (logo, menu, paper, theme switch) and footer shared
 * by the pages. Everything comes from config.js.
 * Placeholders in the page: <header id="site-header">, <footer id="site-footer">;
 * <body data-page="sizing|validation|cite">. The theme is set early by an inline
 * script in <head> (html[data-theme]); this file adds the switch.
 */
(function () {
  'use strict';
  const CFG = window.EMS_CONFIG, P = CFG.PAPER;
  const page = document.body.dataset.page;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const home = page === 'sizing' ? '' : 'index.html';

  const paperWhere = P.DOI ? `${P.journal}, ${P.year}` : `${P.journal} (${P.status})`;
  const paperLink = P.DOI ? `https://doi.org/${P.DOI}` : null;

  /** plain-text and BibTeX citation of the paper */
  function citation() {
    return `${P.authors}, "${P.title}", ${paperWhere}${P.DOI ? ', doi:' + P.DOI : ''}.`;
  }
  function bibtex() {
    const authors = P.bibAuthors.join(' and\n            ');
    const vol = P.volume ? `,\n  volume  = {${P.volume}},\n  pages   = {${P.pages}}` : '';
    return P.DOI
      ? `@article{deAngelis${P.year}multirotors,\n  author  = {${authors}},\n  title   = {${P.title}},\n  journal = {${P.journal}}${vol},\n  year    = {${P.year}},\n  doi     = {${P.DOI}}\n}`
      : `@unpublished{deAngelis${P.year}sizing,\n  author = {${authors}},\n  title  = {${P.title}},\n  note   = {Submitted to ${P.journal}, ${P.status}},\n  year   = {${P.year}}\n}`;
  }

  /** plain-text (HTML) and BibTeX citation of the software; @misc, which every BibTeX style knows */
  const S = CFG.SOFTWARE;
  const swLink = S.DOI ? `https://doi.org/${S.DOI}` : CFG.REPO_URL;
  const swWhere = `Software, version ${CFG.VERSION}, ${CFG.LAB.name}, University of Bologna, ${S.year}`;
  function softwareCitationHTML() {
    return `${esc(S.authors)}. <i>${esc(S.title)}.</i> ${esc(swWhere)}. ` +
      `<a href="${swLink}">${S.DOI ? 'doi:' + esc(S.DOI) : esc(swLink.replace(/^https:\/\//, ''))}</a>`;
  }
  function softwareBibtex() {
    const [name, rest] = S.title.split(':');
    return `@misc{Costantini${S.year}${name},\n` +
      `  author = {${S.bibAuthors.join(' and ')}},\n` +
      `  title  = {{${name}}:${rest}},\n` +
      `  note   = {${swWhere.replace(`, ${S.year}`, '')}},\n` +
      `  year   = {${S.year}},\n` +
      `  url    = {${S.DOI ? swLink : CFG.REPO_URL}}` +
      (S.DOI ? `,\n  doi    = {${S.DOI}}` : '') + `\n}`;
  }

  function copy(text, btn) {
    // a button with an icon keeps it: only its text label changes
    const label = btn.querySelector('span') || btn;
    const done = () => { const t = label.textContent; label.textContent = 'Copied'; setTimeout(() => { label.textContent = t; }, 1200); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* nothing */ }
      ta.remove();
    }
  }

  // ------------------------------------------------------------ theme
  const root = document.documentElement;
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  function themeButton(btn) {
    const dark = root.dataset.theme === 'dark';
    btn.innerHTML = dark ? SUN : MOON;
    btn.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
    btn.setAttribute('aria-label', btn.title);
  }
  function setTheme(t, btn, store) {
    root.dataset.theme = t;
    if (store) { try { localStorage.setItem('ems-theme', t); } catch (e) { /* file:// or private mode */ } }
    themeButton(btn);
    document.dispatchEvent(new CustomEvent('ems-theme'));
  }

  // ------------------------------------------------------------ header
  const header = document.getElementById('site-header');
  if (header) {
    const item = (href, label, id) => `<a href="${href}"${page === id ? ' class="current" aria-current="page"' : ''}>${label}</a>`;
    header.className = 'band';
    const PAGES = {
      sizing: ['Sizer', 'Hover endurance and best battery of a battery-powered multirotor.'],
      validation: ['Validation', 'The model against the nine multirotors of the paper, without tuning.'],
      cite: ['Cite', 'How to cite the model and the software.'],
    };
    const [sub, tagline] = PAGES[page] || PAGES.sizing;
    header.innerHTML = `<div class="wrap band-top">
        <a class="brand" href="${CFG.LAB.url || home || '#'}" title="Page of the ${esc(CFG.LAB.name)}"><img src="assets/logo_lab_light.svg" alt="${esc(CFG.LAB.name)}" width="83" height="48"></a>
        <nav aria-label="Main">
          ${item(home || '#', 'Sizer', 'sizing')}
          ${item('validation.html', 'Validation', 'validation')}
          ${item('cite.html', 'Cite', 'cite')}
        </nav>
        <button type="button" class="theme" id="theme"></button>
      </div>
      <div class="wrap band-main">
        <div class="title">
          <h1>${esc(CFG.APP_NAME)}${sub ? `<span>${esc(sub)}</span>` : ''}</h1>
          <p>${esc(tagline)}</p>
        </div>
        <div class="paper">
          <span class="paper-kicker">Model and validation</span>
          <span class="paper-title">${paperLink ? `<a href="${paperLink}">${esc(P.title)}</a>` : esc(P.title)}</span>
          <span class="paper-where"><span class="paper-lead">Model: </span><a class="paper-authors" href="${paperLink || 'cite.html'}" title="${esc(P.title)}">${esc(P.short)}</a>, ${esc(paperWhere)}
            <button type="button" class="ghost" id="hero-bib">Copy BibTeX</button></span>
        </div>
      </div>`;
    header.querySelector('#hero-bib').addEventListener('click', (e) => copy(bibtex(), e.currentTarget));
    const btn = header.querySelector('#theme');
    themeButton(btn);
    btn.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', btn, true));
    // follow the system theme until the user picks one
    const mq = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', (e) => {
        let stored = null;
        try { stored = localStorage.getItem('ems-theme'); } catch (err) { /* nothing */ }
        if (!stored) setTheme(e.matches ? 'dark' : 'light', btn, false);
      });
    }
  }

  // ------------------------------------------------------------ footer
  const footer = document.getElementById('site-footer');
  if (footer) {
    footer.className = 'site-footer';
    const repo = /OWNER|TODO/.test(CFG.REPO_URL) ? '' : ` &middot; <a href="${CFG.REPO_URL}">Source code</a>`;
    footer.innerHTML = `<div class="wrap">
      <span><b>${esc(CFG.APP_NAME)}</b> v${esc(CFG.VERSION)}</span> &middot;
      <span>${esc(CFG.LAB.name)}, ${esc(CFG.LAB.affiliation)}</span> &middot;
      <span>Code: <a href="LICENSE">${esc(CFG.LICENSE)}</a> (logo and names excluded)</span>${repo}
      &middot; <span>Works offline once opened</span>
    </div>`;
  }

  // the "Cite" block, where the page has one
  const ct = document.getElementById('cite-text');
  if (ct) {
    ct.innerHTML = `${esc(P.authors)}. <i>${esc(P.title)}.</i> ${esc(paperWhere)}.` +
      (P.DOI ? ` <a href="${paperLink}">doi:${esc(P.DOI)}</a>` : '');
    document.getElementById('bibtex').textContent = bibtex();
    document.getElementById('copybib').addEventListener('click', (e) => copy(bibtex(), e.currentTarget));
  }
  const st = document.getElementById('cite-sw-text');
  if (st) {
    st.innerHTML = softwareCitationHTML();
    document.getElementById('bibtex-sw').textContent = softwareBibtex();
    document.getElementById('copybib-sw').addEventListener('click', (e) => copy(softwareBibtex(), e.currentTarget));
  }

  // visit counter (config.js ANALYTICS): only on the published site, never locally or from disk
  const A = CFG.ANALYTICS;
  if (A && A.goatcounter && location.hostname === A.host) {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.dataset.goatcounter = A.goatcounter;
    document.head.appendChild(s);
  }

  // offline use (sw.js): on the published site; on a local server only if asked
  // (localStorage 'ems-sw' = '1'), so that edits show at once while developing
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  let askSW = false;
  try { askSW = localStorage.getItem('ems-sw') === '1'; } catch (e) { /* nothing */ }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && (!local || askSW)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* online only */ }));
  }

  window.EMS_CHROME = { citation, bibtex, softwareBibtex, copy };
})();
