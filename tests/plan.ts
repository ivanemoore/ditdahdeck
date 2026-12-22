// Activation planner: sun times, band outlook, best bands and the spot comment.
import { bandOutlook, bestBands, spotComment, sunTimes } from '../src/plan';
import { estimateBands } from '../src/solar';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
// Phoenix, 21 June 2026 (MST = UTC-7): sunrise ~05:19, sunset ~19:42 local.
const day = new Date('2026-06-21T07:00:00Z');
const s = sunTimes(33.45, -112.07, day);
const hm = (d: Date | null) => d ? new Date(d.getTime() - 7 * 3600_000).toISOString().slice(11, 16) : '--';
ok(Math.abs(Date.parse(`2026-06-21T05:19:00-07:00`) - s.rise!.getTime()) < 5 * 60_000, `Phoenix sunrise ${hm(s.rise)}`);
ok(Math.abs(Date.parse(`2026-06-21T19:42:00-07:00`) - s.set!.getTime()) < 5 * 60_000, `Phoenix sunset ${hm(s.set)}`);
ok(s.dawn! < s.rise! && s.dusk! > s.set!, `twilight around them (${hm(s.dawn)}, ${hm(s.dusk)})`);
// Tromsø in June: no sunset
const t = sunTimes(69.65, 18.96, new Date('2026-06-20T22:00:00Z'));
ok(!t.rise && !t.set, 'midnight sun: no sunrise or sunset');
const bands = estimateBands(150, 2);
const noon = bandOutlook(33.45, -112.07, new Date('2026-06-21T18:00:00Z'), 120, bands);
ok(noon.length === 5 && noon.every((x) => x.light === 'day'), 'midday window is daylight');
const night = bandOutlook(33.45, -112.07, new Date('2026-06-22T08:00:00Z'), 60, bands);
ok(night[0].light === 'night' && night[0].bands[0].cond === 'Good', 'night: 80-40 m good');
const best = bestBands(noon, ['40', '20', '17', '15', '10', '6']);
ok(best[0] === '20' || best[0] === '17' || best[0] === '15' || best[0] === '10', `daytime best bands at SFI 150: ${best.join(',')}`);
ok(!best.includes('6'), 'bands outside the HF groups are left out');
const c = spotComment({ sig: 'POTA', ref: 'US-0262', name: 'Harris Neck', modes: ['CW', 'SSB'], bands: ['20', '40'], qrp: true });
ok(c === 'POTA US-0262 · Harris Neck · QRP · CW/SSB · 20m 40m', `comment: ${c}`);
if (failed) process.exit(1);
console.log('All planner tests passed');
