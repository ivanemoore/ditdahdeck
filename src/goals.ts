// Hunter goals and streaks: "10 new parks this month", "all 50 states on 20 m CW", countries, grids, park QSOs,
// and how many days in a row you've made contacts (or hunted parks).
import { bandOf } from './bands';
import type { Qso } from './log/qso';

export type GoalKind = 'newParks' | 'parkQsos' | 'states' | 'dxcc' | 'grids' | 'qsos';
export type GoalPeriod = 'month' | 'year' | 'ever' | 'week';
export interface Goal { id: string; kind: GoalKind; target: number; period: GoalPeriod; band?: string; mode?: string; label?: string }

export const GOAL_KINDS: { kind: GoalKind; label: string; unit: string; defTarget: number }[] = [
  { kind: 'newParks', label: 'New parks hunted', unit: 'new parks', defTarget: 10 },
  { kind: 'parkQsos', label: 'Park contacts (hunting)', unit: 'park QSOs', defTarget: 50 },
  { kind: 'states', label: 'US states', unit: 'states', defTarget: 50 },
  { kind: 'dxcc', label: 'Countries (DXCC)', unit: 'countries', defTarget: 100 },
  { kind: 'grids', label: 'Grid squares', unit: 'grids', defTarget: 100 },
  { kind: 'qsos', label: 'QSOs', unit: 'QSOs', defTarget: 100 },
];

const US = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const POTA_REF = /^[A-Z0-9]{1,4}-\d{4,5}$/;
const parkRefs = (q: Qso) => (q.theirRef && (q.theirSig === 'POTA' || !q.theirSig) ? q.theirRef.split(',').map((r) => r.trim().toUpperCase()).filter((r) => POTA_REF.test(r)) : []);

/** Start of the goal's period (UTC), or 0 for "ever". */
export function periodStart(p: GoalPeriod, now = new Date()): number {
  if (p === 'ever') return 0;
  if (p === 'year') return Date.UTC(now.getUTCFullYear(), 0, 1);
  if (p === 'month') return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const d = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return d - ((now.getUTCDay() + 6) % 7) * 86_400_000; // weeks start on Monday
}
export const periodLabel = (p: GoalPeriod) => (p === 'ever' ? 'all time' : p === 'year' ? 'this year' : p === 'month' ? 'this month' : 'this week');

/** How far along a goal is. `dxccOf` gives a call's DXCC entity number. `hunting` excludes your own activation QSOs where that matters. */
export function goalProgress(g: Goal, all: Qso[], dxccOf: (call: string) => number | null, importedParks: Iterable<string> = []): { have: number; target: number; done: boolean; latest?: string } {
  const from = periodStart(g.period);
  const match = (q: Qso) => (!g.band || bandOf(q.freqHz)?.name === g.band) && (!g.mode || q.mode === g.mode || (g.mode === 'DATA' && !['SSB', 'CW', 'AM', 'FM'].includes(q.mode)));
  const inPeriod = (q: Qso) => Date.parse(q.timeOn) >= from;
  const set = new Set<string>();
  let latest: string | undefined;
  if (g.kind === 'newParks') {
    // New = never hunted before the period started (your imported hunted list counts as "before").
    const before = new Set<string>(g.period === 'ever' ? [] : [...importedParks].map((r) => r.toUpperCase()));
    const sorted = all.slice().sort((a, b) => a.timeOn.localeCompare(b.timeOn));
    for (const q of sorted) {
      if (!match(q)) continue;
      for (const r of parkRefs(q)) {
        if (!inPeriod(q)) before.add(r);
        else if (!before.has(r) && !set.has(r)) { set.add(r); latest = r; }
      }
    }
  } else {
    let n = 0;
    for (const q of all) {
      if (!inPeriod(q) || !match(q)) continue;
      if (g.kind === 'qsos') n++;
      else if (g.kind === 'parkQsos') { if (parkRefs(q).length) n++; }
      else if (g.kind === 'states') { const s = q.state?.toUpperCase(); if (s && US.has(s) && (q.dxcc == null || q.dxcc === 291 || q.dxcc === 6 || q.dxcc === 110)) set.add(s); }
      else if (g.kind === 'dxcc') { const d = q.dxcc ?? dxccOf(q.call); if (d) set.add(String(d)); }
      else if (g.kind === 'grids') { const gr = q.grid?.slice(0, 4).toUpperCase(); if (gr && /^[A-R]{2}\d\d$/.test(gr)) set.add(gr); }
    }
    if (g.kind === 'qsos' || g.kind === 'parkQsos') return { have: n, target: g.target, done: n >= g.target };
  }
  return { have: set.size, target: g.target, done: set.size >= g.target, latest };
}

/** States still needed for a states goal. */
export function statesNeeded(g: Goal, all: Qso[]): string[] {
  const from = periodStart(g.period);
  const have = new Set(all.filter((q) => Date.parse(q.timeOn) >= from && (!g.band || bandOf(q.freqHz)?.name === g.band) && (!g.mode || q.mode === g.mode)).map((q) => q.state?.toUpperCase()));
  return [...US].filter((s) => !have.has(s));
}

/** Days in a row (UTC) with at least one QSO that passes `pick`: the current run (today or ending yesterday) and the best. */
export function streak(all: Qso[], pick: (q: Qso) => boolean = () => true, now = new Date()): { current: number; best: number; today: boolean } {
  const days = new Set(all.filter(pick).map((q) => q.timeOn.slice(0, 10)));
  const key = (t: number) => new Date(t).toISOString().slice(0, 10);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let cur = 0;
  let t = days.has(key(today)) ? today : today - 86_400_000;
  while (days.has(key(t))) { cur++; t -= 86_400_000; }
  let best = 0, run = 0, prev = 0;
  for (const d of [...days].sort()) {
    const ms = Date.parse(`${d}T00:00:00Z`);
    run = prev && ms - prev === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = ms;
  }
  return { current: cur, best, today: days.has(key(today)) };
}
export const isHunt = (q: Qso) => parkRefs(q).length > 0 || (!!q.theirRef && !!q.theirSig);
