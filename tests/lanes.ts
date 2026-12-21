import { bestSpot, freeLanes, occupancy } from '../src/digi/lanes';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const o = { width: 50 };
// A busy band: signals every 100 Hz from 300 to 1500, then nothing until one at 2400.
const sig = [...Array(13)].map((_, i) => ({ hz: 300 + i * 100, width: 50 })).concat([{ hz: 2400, width: 50 }]);
const busy = occupancy(sig, o);
const lanes = freeLanes(busy, o);
ok(lanes.some((l) => l.lo <= 1600 && l.hi >= 2380), `big gap found: ${JSON.stringify(lanes)}`);
const b = bestSpot(lanes, o, 1500)!;
ok(b.hz >= 1600 && b.hz + 50 <= 2385, `best spot in the gap: ${b.hz}`);
ok(!sig.some((s) => b.hz < s.hz + s.width + 15 && b.hz + 50 > s.hz - 15), 'clear of every signal');
// Gaps narrower than the signal plus guards are not lanes.
const tight = freeLanes(occupancy([{ hz: 1000, width: 50 }, { hz: 1090, width: 50 }], { width: 50, min: 1000, max: 1200 }), { width: 50, min: 1000, max: 1200 });
ok(!tight.some((l) => l.lo >= 1050 && l.hi <= 1100), 'no lane squeezed between two close signals');
// Waterfall energy marks busy bins too.
const binHz = 5.86, e = new Float32Array(512).fill(1);
for (let k = Math.round(700 / binHz); k < Math.round(900 / binHz); k++) e[k] = 50;
const eb = occupancy([], { width: 60 }, e, binHz);
ok(freeLanes(eb, { width: 60 }).every((l) => l.hi <= 700 || l.lo >= 900), 'energy on the waterfall counts as busy');
ok(bestSpot([], o, 1000) === null, 'no lanes: no spot');
console.log(fail ? `${fail} FAILED` : 'All lane tests passed');
process.exit(fail ? 1 : 0);
