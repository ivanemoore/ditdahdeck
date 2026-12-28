import { theirActs } from '../refs/newref';
// Logbook helpers: filtering, duplicates, day groups, distance and program roles. No DOM here.
import { bandOf } from '../bands';
import { distanceMiles, gridToLatLon } from '../geo';
import type { Qso } from './qso';

/** Where the other station was: stored lat/lon, else their grid. */
export function qsoLatLon(q: Qso): [number, number] | null {
  if (typeof q.lat === 'number' && typeof q.lon === 'number') return [q.lat, q.lon];
  return q.grid ? gridToLatLon(q.grid) : null;
}
/** Where I was: my grid in the QSO, else the fallback grid. */
export function myLatLon(q: Qso, fallbackGrid = ''): [number, number] | null {
  return gridToLatLon(q.myGrid || fallbackGrid);
}
/** Distance in miles: the stored value, else worked out from the grids (null if unknown). */
export function qsoMiles(q: Qso, fallbackGrid = ''): number | null {
  if (typeof q.distKm === 'number') return q.distKm / 1.609344;
  const a = myLatLon(q, fallbackGrid), b = qsoLatLon(q);
  return a && b ? distanceMiles(a, b) : null;
}
/** Fill in distKm where it can be worked out. Returns how many were filled. */
export function backfillDistance(list: Qso[], fallbackGrid = ''): number {
  let n = 0;
  for (const q of list) {
    if (typeof q.distKm === 'number') continue;
    const mi = qsoMiles(q, fallbackGrid);
    if (mi !== null) { q.distKm = Math.round(mi * 1.609344 * 10) / 10; n++; }
  }
  return n;
}

const refsOf = (s?: string) => (s ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(',');
const myRefsOf = (q: Qso) => (q.myActs?.length ? q.myActs.map((a) => a.ref) : (q.myRef ?? '').split(',')).map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(',');

/**
 * Duplicates: the same call on the same UTC day, band and mode, for the same place — their reference(s) and
 * my activation (several parks in a day, or another band or mode, are separate contacts).
 * Returns the ids of every QSO that has a twin, grouped.
 */
export function findDuplicates(list: Qso[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const q of list) {
    const k = [q.call.toUpperCase(), q.timeOn.slice(0, 10), refsOf(q.theirRef), myRefsOf(q),
      `${bandOf(q.freqHz)?.name ?? ''}|${q.mode}`].join('#');
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(q.id);
  }
  for (const [k, ids] of groups) if (ids.length < 2) groups.delete(k);
  return groups;
}

export interface LogFilter {
  sig?: string; ref?: string; text?: string; ids?: Set<string>;
  /** UTC dates, inclusive (YYYY-MM-DD). */
  from?: string; to?: string;
  band?: string; mode?: string;
  /** Which side the program/reference must be on: 'hunted' = theirs, 'activated' = mine. */
  role?: '' | 'hunted' | 'activated';
  /** Current activation: QSOs logged today (UTC) at all of these references. */
  act?: { sig: string; ref: string }[];
}
const split = (s?: string) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
/** My activation references (only ones with a reference). */
export const myActsOf = (q: Qso) => (q.myActs?.length ? q.myActs.filter((a) => a.sig && a.ref?.trim()) : split(q.myRef).map((ref) => ({ sig: q.mySig ?? '', ref })).filter((a) => a.sig));
/** Their references (only when the program is known). */
/** Their programs and references, each reference with its own program (refs/newref.ts). */
export const theirActsOf = (q: Qso) => (q.theirSig || q.theirActs?.length ? theirActs(q) : []);
/** Programs in the log (theirs and mine), for the filter list. */
export function programsIn(list: Qso[]): string[] {
  const s = new Set<string>();
  for (const q of list) for (const a of [...theirActsOf(q), ...myActsOf(q)]) s.add(a.sig.toUpperCase());
  return [...s].sort();
}
/** Does the QSO involve this program / reference, on either side? */
export function matchesFilter(q: Qso, f: LogFilter): boolean {
  if (f.ids && !f.ids.has(q.id)) return false;
  const d = q.timeOn.slice(0, 10);
  if (f.from && d < f.from) return false;
  if (f.to && d > f.to) return false;
  if (f.band && bandOf(q.freqHz)?.name !== f.band) return false;
  if (f.mode && q.mode !== f.mode) return false;
  if (f.act) {
    if (!f.act.length || d !== new Date().toISOString().slice(0, 10)) return false;
    const mine = myActsOf(q).map((a) => `${a.sig}|${a.ref}`.toUpperCase());
    if (!f.act.every((a) => mine.includes(`${a.sig}|${a.ref.trim()}`.toUpperCase()))) return false;
  }
  const sig = f.sig?.toUpperCase() ?? '';
  const ref = f.ref?.trim().toUpperCase() ?? '';
  if (sig || ref) {
    const pool = f.role === 'hunted' ? theirActsOf(q) : f.role === 'activated' ? myActsOf(q) : [...theirActsOf(q), ...myActsOf(q)];
    const hit = pool.some((x) => (!sig || x.sig.toUpperCase() === sig) && (!ref || x.ref.toUpperCase().includes(ref)));
    if (!hit) return false;
  }
  const t = f.text?.trim().toUpperCase() ?? '';
  if (t && ![q.call, q.name ?? '', q.comment ?? '', q.state ?? '', q.country ?? '', q.grid ?? ''].some((v) => v.toUpperCase().includes(t))) return false;
  return true;
}

export interface DayGroup { date: string; qsos: Qso[] }
/** Newest day first, newest QSO first within a day. */
export function groupByDay(list: Qso[]): DayGroup[] {
  const out: DayGroup[] = [];
  const sorted = [...list].sort((a, b) => b.timeOn.localeCompare(a.timeOn));
  for (const q of sorted) {
    const d = q.timeOn.slice(0, 10);
    if (out.at(-1)?.date !== d) out.push({ date: d, qsos: [] });
    out.at(-1)!.qsos.push(q);
  }
  return out;
}
/** A preset date range → UTC from/to dates. */
export function dateRange(preset: string, now = new Date(), from = '', to = ''): { from?: string; to?: string } {
  const day = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  switch (preset) {
    case 'today': return { from: day(0), to: day(0) };
    case 'yesterday': return { from: day(1), to: day(1) };
    case '7': return { from: day(6) };
    case '30': return { from: day(29) };
    case 'year': return { from: `${now.getUTCFullYear()}-01-01` };
    case 'lastyear': return { from: `${now.getUTCFullYear() - 1}-01-01`, to: `${now.getUTCFullYear() - 1}-12-31` };
    case 'act': return {};
    case 'custom': return { from: from || undefined, to: to || undefined };
    default: return {};
  }
}

/** "Sat 19 Dec 2026" */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Who was where: "They were activating POTA US-1234", "You were activating US-0001 (they hunted)", or both (P2P). */
export function roleText(q: Qso): string {
  const mine = q.myActs?.length ? q.myActs.map((a) => `${a.sig} ${a.ref}`) : q.myRef ? [`${q.mySig ?? ''} ${q.myRef}`.trim()] : [];
  const theirs = q.theirRef ? `${q.theirSig ?? ''} ${q.theirRef}`.trim() : '';
  if (mine.length && theirs) return `Park-to-park: they were at ${theirs}, you at ${mine.join(', ')}`;
  if (theirs) return `They were activating ${theirs} (you hunted)`;
  if (mine.length) return `You were activating ${mine.join(', ')} (they hunted)`;
  return '';
}
