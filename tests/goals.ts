// Hunter goals and streaks.
import { goalProgress, isHunt, periodStart, statesNeeded, streak, type Goal } from '../src/goals';
import type { Qso } from '../src/log/qso';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
let n = 0;
const q = (day: string, extra: Partial<Qso> = {}): Qso => ({ id: String(n++), timeOn: `${day}T15:00:00Z`, call: `K${n}AA`, freqHz: 14_250_000, mode: 'SSB', rstSent: '59', rstRcvd: '59', myCall: 'K7STY', ...extra });
const now = new Date();
const ymd = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
const thisMonth = new Date(periodStart('month')).toISOString().slice(0, 10);
const lastYear = `${now.getUTCFullYear() - 1}-06-01`;
const log = [
  q(lastYear, { theirSig: 'POTA', theirRef: 'US-0001' }),
  q(thisMonth, { theirSig: 'POTA', theirRef: 'US-0001' }),             // not new: hunted last year
  q(thisMonth, { theirSig: 'POTA', theirRef: 'US-0002,US-0003' }),     // two new
  q(thisMonth, { theirSig: 'POTA', theirRef: 'US-0004', mode: 'CW' }), // new
  q(thisMonth, { state: 'AZ', mode: 'CW' }), q(thisMonth, { state: 'GA', mode: 'CW' }), q(thisMonth, { state: 'AZ', mode: 'CW', freqHz: 7_030_000 }),
  q(thisMonth, { grid: 'EM91ip' }), q(thisMonth, { grid: 'DM43' }), q(thisMonth, { grid: 'zz' }),
];
const g = (x: Partial<Goal>): Goal => ({ id: 'g', kind: 'newParks', target: 10, period: 'month', ...x });
ok(goalProgress(g({}), log, () => null).have === 3, 'new parks this month (n-fer counts each park, earlier parks don\'t)');
ok(goalProgress(g({}), log, () => null, ['US-0002']).have === 2, 'imported hunted list counts as already worked');
ok(goalProgress(g({ period: 'ever' }), log, () => null).have === 4, 'new parks all time');
ok(goalProgress(g({ kind: 'states', band: '20', mode: 'CW' }), log, () => null).have === 2, 'states on 20 m CW');
ok(statesNeeded(g({ kind: 'states', band: '20', mode: 'CW' }), log).length === 48, '48 states still needed');
ok(goalProgress(g({ kind: 'grids' }), log, () => null).have === 2, 'grids (bad grids ignored)');
ok(goalProgress(g({ kind: 'dxcc' }), log, (c) => (c.startsWith('K') ? 291 : null)).have === 1, 'countries');
ok(goalProgress(g({ kind: 'parkQsos', target: 3 }), log, () => null).done, 'park QSOs goal done');
const s = streak([q(ymd(0)), q(ymd(1)), q(ymd(2)), q(ymd(5)), q(ymd(6)), q(ymd(7)), q(ymd(8))]);
ok(s.current === 3 && s.best === 4 && s.today, `streak: current ${s.current}, best ${s.best}`);
const s2 = streak([q(ymd(1)), q(ymd(2))]);
ok(s2.current === 2 && !s2.today, 'a streak ending yesterday still counts (today isn\'t over)');
ok(streak([q(ymd(3))]).current === 0, 'broken streak');
ok(isHunt(log[1]) && !isHunt(log[4]), 'hunting QSOs');
if (failed) process.exit(1);
console.log('All goal tests passed');
