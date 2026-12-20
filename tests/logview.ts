import { dateRange, backfillDistance, findDuplicates, groupByDay, matchesFilter, programsIn, qsoMiles, roleText } from '../src/log/logview';
import type { Qso } from '../src/log/qso';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
let n = 0;
const q = (call: string, t: string, extra: Partial<Qso> = {}) =>
  ({ id: `q${n++}`, call, timeOn: t, freqHz: 14062000, mode: 'CW', rstSent: '599', rstRcvd: '579', myCall: 'K7STY', ...extra }) as Qso;
const log = [
  q('W1AW', '2026-12-19T18:01:00Z', { myActs: [{ sig: 'POTA', ref: 'US-1061' }] }),
  q('W1AW', '2026-12-19T18:40:00Z', { myActs: [{ sig: 'POTA', ref: 'US-1061' }], freqHz: 7030000 }),
  q('W1AW', '2026-12-19T20:00:00Z', { myActs: [{ sig: 'POTA', ref: 'US-0001' }] }),
  q('N0CALL', '2026-12-19T21:00:00Z', { theirSig: 'LLOTA', theirRef: 'US-0042', grid: 'DM79ku', myGrid: 'DM43cf' }),
  q('N0CALL', '2026-12-20T01:00:00Z', { theirSig: 'LLOTA', theirRef: 'US-0042' }),
  q('KD7S', '2026-12-20T02:00:00Z'), q('KD7S', '2026-12-20T03:00:00Z'),
];
const d = findDuplicates(log);
ok(d.size === 1, `one duplicate group (no program, same day, band and mode): ${d.size}`);
ok(![...d.values()].flat().includes(log[1].id), 'the same park on 20m and 40m the same day is not a duplicate');
ok(![...d.values()].flat().includes(log[2].id), 'a different park the same day is not a duplicate');
ok(![...d.values()].flat().includes(log[4].id), 'the next UTC day is not a duplicate');
ok(log.filter((x) => matchesFilter(x, { sig: 'LLOTA', ref: 'us-0042' })).length === 2, 'filter by program and reference (theirs)');
ok(log.filter((x) => matchesFilter(x, { ref: 'US-1061' })).length === 2, 'filter by my activation reference');
ok(programsIn(log).join() === 'LLOTA,POTA', 'programs listed');
const g = groupByDay(log);
ok(g.length === 2 && g[0].date === '2026-12-20' && g[0].qsos[0].call === 'KD7S', 'days newest first');
const mi = qsoMiles(log[3]);
ok(mi !== null && mi > 300 && mi < 700, `distance from grids ${mi?.toFixed(0)} mi`);
ok(backfillDistance(log, 'DM43cf') >= 1 && typeof log[3].distKm === 'number', 'distance stored');
ok(/They were activating LLOTA US-0042/.test(roleText(log[3])), 'role: hunter');
ok(/You were activating POTA US-1061/.test(roleText(log[0])), 'role: activator');
ok(log.filter((x) => matchesFilter(x, { ...dateRange('today', new Date('2026-12-20T12:00:00Z')) })).length === 3, 'date range: today');
ok(log.filter((x) => matchesFilter(x, { band: '40' })).length === 1, 'band filter');
const odd = [q('A1A', '2026-12-19T01:00:00Z', { myActs: [{ sig: 'LLOTA', ref: '' }] }), q('B1B', '2026-12-19T01:00:00Z', { theirRef: 'US-0001' })];
ok(!programsIn(odd).length && !odd.some((x) => matchesFilter(x, { sig: 'LLOTA' })), 'program without a reference is ignored');
ok(log.filter((x) => matchesFilter(x, { sig: 'POTA', role: 'hunted' })).length === 0 && log.filter((x) => matchesFilter(x, { sig: 'POTA', role: 'activated' })).length === 3, 'role: hunted vs activated');
const t0 = new Date().toISOString().slice(0, 10);
const cur = [q('C1A', `${t0}T00:30:00Z`, { myActs: [{ sig: 'POTA', ref: 'US-1061' }] }), q('C1B', `${t0}T00:40:00Z`, { myActs: [{ sig: 'POTA', ref: 'US-0001' }] }), q('C1C', '2020-01-01T00:00:00Z', { myActs: [{ sig: 'POTA', ref: 'US-1061' }] })];
ok(cur.filter((x) => matchesFilter(x, { act: [{ sig: 'POTA', ref: 'US-1061' }] })).map((x) => x.call).join() === 'C1A', 'current activation: today at this reference');
console.log(failed ? `${failed} FAILED` : 'All logbook tests passed');
process.exit(failed ? 1 : 0);
