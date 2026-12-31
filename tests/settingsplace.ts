// Every account field the Settings dialog reads lives inside the Settings dialog (a section once landed in the
// Activation log files dialog by mistake), and every Settings heading is placed on a page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACCOUNTS } from '../src/ui/settingsnav';
const m = readFileSync(new URL('../src/ui/markup.ts', import.meta.url), 'utf8');
const nav = readFileSync(new URL('../src/ui/settingsnav.ts', import.meta.url), 'utf8');
const dlg = readFileSync(new URL('../src/ui/settingsdialog.ts', import.meta.url), 'utf8');
const a = m.indexOf('<dialog id="dlgSettings"'), b = m.indexOf('</dialog>', a);
assert.ok(a > 0 && b > a);
const inside = m.slice(a, b), outside = m.slice(0, a) + m.slice(b);
const ids = new Set<string>(ACCOUNTS.flatMap((x) => x.any.flat()));
// The fields settingsdialog.ts loads and saves (upXxx, lkXxx, sXxx).
for (const [, id] of dlg.matchAll(/inp\('#((?:up|lk)[A-Z][A-Za-z0-9]*)'\)/g)) ids.add(id);
for (const id of ids) {
  if (!m.includes(`id="${id}"`)) continue; // built elsewhere
  assert.ok(inside.includes(`id="${id}"`), `#${id} is in the Settings dialog`);
  assert.ok(!outside.includes(`id="${id}"`), `#${id} isn't also in another dialog`);
}
// Each <h3> in Settings has a page in settingsnav (or it lands on the wrong one).
const pats = [...nav.matchAll(/match: \/(.+?)\/,/g)].map((x) => new RegExp(x[1]));
for (const [, h] of inside.matchAll(/<h3(?: hidden)?>([^<]+)/g)) {
  const t = h.trim();
  assert.ok(pats.some((p) => p.test(t)), `Settings heading "${t}" has a page`);
}
console.log(`PASS  ${ids.size} account fields inside Settings; every Settings heading has a page`);
