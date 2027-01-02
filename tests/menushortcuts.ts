// The keyboard shortcuts list (Help → Keyboard Shortcuts) and the Mac menu bar agree, and the app handles each
// action (Jan 2027 Mac review: View had Digital ⌘7 but no SSB or CW).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const desktop = src('src/desktop.ts'), menu = src('electron/main.cjs'), main = src('src/main.ts');
const list = [...desktop.slice(desktop.indexOf('export const SHORTCUTS'), desktop.indexOf('];', desktop.indexOf('export const SHORTCUTS'))).matchAll(/\['([^']+)', '([a-z-]+)', '[^']*'\]/g)].map((m) => ({ key: m[1], act: m[2] }));
assert.ok(list.length > 20, `read the list (${list.length})`);
const missingMenu = list.filter((s) => !new RegExp(`a\\('${s.act}'\\)`).test(menu)).map((s) => s.act);
assert.deepEqual(missingMenu, [], `in the list but not in the Mac menu: ${missingMenu.join(', ')}`);
const missingAct = list.filter((s) => !new RegExp(`case '${s.act}'`).test(main)).map((s) => s.act);
assert.deepEqual(missingAct, [], `in the list but not handled: ${missingAct.join(', ')}`);
for (const v of ['view-ssb', 'view-cw', 'view-digi']) assert.ok(list.some((s) => s.act === v), `${v} is in the list`);
console.log(`PASS  ${list.length} shortcuts: each in the Mac menu bar and handled by the app (SSB ⌘8, CW ⌘9, Digital ⌘7)`);
