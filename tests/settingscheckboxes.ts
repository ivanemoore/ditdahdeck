// Every checkbox in the Settings window uses a layout the stylesheet has: <label><span><input …> text</span></label>,
// or a label with the inl / ck class (or its own style). Jan 2027 review: four new checkboxes used a "chk" class that
// doesn't exist, so each sat alone in the middle of a line with its words underneath.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const markup = readFileSync(new URL('../src/ui/markup.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const start = markup.indexOf('<dialog id="dlgSettings">');
const dlg = markup.slice(start, markup.indexOf('</dialog>', start));
const bad: string[] = [];
let n = 0;
for (const m of dlg.matchAll(/<label([^>]*)>\s*(<span>)?\s*<input type="checkbox"([^>]*)>/g)) {
  n++;
  const attrs = m[1], wrapped = !!m[2];
  if (/data-mr(band|mode)/.test(m[3])) continue; // the band and mode grids have their own layout
  const cls = /class="([^"]*)"/.exec(attrs)?.[1].split(/\s+/) ?? [];
  const styled = /style="/.test(attrs) || cls.some((c) => ['inl', 'ck'].includes(c));
  for (const c of cls) if (!new RegExp(`\\.${c}\\b`).test(css)) bad.push(`${(/id="([^"]*)"/.exec(m[3]) ?? [])[1]}: class "${c}" isn't in styles.css`);
  if (!wrapped && !styled) bad.push(`${(/id="([^"]*)"/.exec(m[3]) ?? [])[1] ?? m[0].slice(0, 60)}${cls.length ? ` (class ${cls.join(' ')})` : ''}`);
}
assert.ok(n > 50, `read the Settings checkboxes (${n})`);
assert.deepEqual(bad, [], `checkboxes without a known layout: ${bad.join(', ')}`);
console.log(`PASS  Settings checkboxes (${n}) all use a layout the stylesheet has`);
