// Every section of the Settings window has a page (a section with no entry lands on Advanced by accident: JS8 did).
import { readFileSync } from 'node:fs';
import { SECTION_PLACES } from '../src/ui/settingsnav';
import { defaults, expandMacro } from '../src/settings';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const markup = readFileSync(new URL('../src/ui/markup.ts', import.meta.url), 'utf8');
const start = markup.indexOf('<dialog id="dlgSettings">');
const dlg = markup.slice(start, markup.indexOf('</dialog>', start));
const titles = [...dlg.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map((m) => m[1].replace(/<[^>]*>/g, '').replace(/\$\{[^}]*\}/g, '').trim());
ok(titles.length > 20, `found the Settings sections (${titles.length})`);
for (const t of titles) {
  const place = SECTION_PLACES.find((p) => p.match.test(t));
  ok(!!place, `"${t}" has a page${place ? ` (${place.page})` : ''}`);
}
ok(SECTION_PLACES.find((p) => p.match.test('JS8'))?.page === 'digital', 'JS8 is on the Digital page');
ok(expandMacro('NAME {MYNAME} DE {MYCALL}', { ...defaults(), myCall: 'N0XYZ', myName: 'Ivan Moore' }, {}) === 'NAME Ivan DE N0XYZ', '{MYNAME} is your first name');
ok(expandMacro('NAME {MYNAME}', { ...defaults(), myName: undefined }, {}) === 'NAME ', '{MYNAME} is empty when no name is set');
console.log(failed ? `\n${failed} FAILED` : '\nAll Settings section tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
