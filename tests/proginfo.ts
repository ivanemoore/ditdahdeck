// Program information: every activatable program has an entry with its name, references and site.
import assert from 'node:assert/strict';
import { PROGRAMS } from '../src/programs';
import { SPOT_ONLY_PROGRAMS } from '../src/spots/spots';
import { PROG_INFO, progInfoHtml } from '../src/proginfo';
// Every program, the spot-only tags (DXpedition, QRP, Satellite, Contest) and the ones spots bring (PGA) too: they
// showed "No details for this program yet" (Jan 2027, K7STY).
for (const p of [...PROGRAMS, ...SPOT_ONLY_PROGRAMS, 'PGA']) assert.ok(PROG_INFO[p]?.name && PROG_INFO[p].refs, `${p} has an entry`);
const h = progInfoHtml('POTA');
assert.match(h, /10 QSOs/); assert.match(h, /pota\.app/); assert.match(h, /docs\.pota\.app/);
assert.match(progInfoHtml('WWBOTA'), /25 QSOs/);
assert.match(progInfoHtml('XYZ'), /No details/);
console.log('PASS  program information for every program');
