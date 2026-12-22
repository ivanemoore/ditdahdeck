// Sun position, night side and band conditions (no network).
import { readFileSync } from 'node:fs';
import { estimateBands, groupOf, nightPolygon, parseHamqsl, subsolar, sunElevation } from '../src/solar';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
// June solstice, 12:00 UTC: sun over ~23.4N near 0 longitude
const s = subsolar(new Date('2026-06-21T12:00:00Z'));
ok(Math.abs(s.lat - 23.4) < 0.3 && Math.abs(s.lon) < 2, `subsolar at the June solstice noon UTC (${s.lat.toFixed(2)}, ${s.lon.toFixed(2)})`);
const d = subsolar(new Date('2026-12-21T18:00:00Z'));
ok(Math.abs(d.lat + 23.4) < 0.3 && Math.abs(d.lon + 90) < 2, `December, 18 UTC (${d.lat.toFixed(2)}, ${d.lon.toFixed(2)})`);
// Phoenix: noon local (19 UTC) sun high, midnight (07 UTC) below
ok(sunElevation(33.4, -112, new Date('2026-06-21T19:30:00Z')) > 75, 'Phoenix summer noon: sun high');
ok(sunElevation(33.4, -112, new Date('2026-06-21T07:30:00Z')) < -20, 'Phoenix midnight: sun down');
const poly = nightPolygon(new Date('2026-12-21T18:00:00Z'));
ok(poly.length > 150 && poly[0][0] === 90, `night polygon closes over the north pole in December (${poly.length} points)`);
const term = poly.find((p) => p[1] === 0)!; // at 0 lon, 18 UTC in December: sunset already happened -> terminator well south? check sun elev ~0
ok(Math.abs(sunElevation(term[0], term[1], new Date('2026-12-21T18:00:00Z'))) < 1, `terminator point has the sun on the horizon (${term[0].toFixed(1)}, 0)`);
const h = parseHamqsl(readFileSync(new URL('./fixtures-solar.xml', import.meta.url), 'utf8'));
ok(!!h && h.sfi === 84 && h.k === 1 && h.bands.length === 4 && h.bands[0].night === 'Good', `parses HamQSL (SFI ${h?.sfi}, K ${h?.k}, ${h?.bands.map((b) => `${b.band} ${b.day}/${b.night}`).join(', ')})`);
const e = estimateBands(150, 2), e2 = estimateBands(150, 6);
ok(e[3].day === 'Good' && e2[3].day === 'Fair' && estimateBands(70, 1)[2].day === 'Poor', 'estimates follow flux and K');
ok(groupOf('40') === '80m-40m' && groupOf('17') === '17m-15m' && groupOf('6') === null && groupOf('70c') === null, 'band groups');
if (failed) process.exit(1);
console.log('All solar tests passed');
