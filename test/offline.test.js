// Offline use: sw.js stores every file that the pages load.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const FILES = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('offline: the files of sw.js exist, and they include everything the pages load', () => {
  FILES.filter((f) => f !== './').forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), `missing ${f}`));
  const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  for (const p of pages) {
    assert.ok(FILES.includes(p), `${p} not stored`);
    const html = fs.readFileSync(path.join(root, p), 'utf8');
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
      if (ref.endsWith('.html') || ref === 'LICENSE') continue;
      assert.ok(FILES.includes(ref), `${p} loads ${ref}, not stored by sw.js`);
    }
  }
  const man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  man.icons.forEach((i) => assert.ok(FILES.includes(i.src), `icon ${i.src} not stored`));
});
