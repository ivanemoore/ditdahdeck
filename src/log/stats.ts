// Logbook statistics: totals, programs (activated / hunted), DXCC, states by band and mode, events. No DOM.
import { ACT_GOALS, actsOf } from '../actfiles';
import { US_STATES, modeClassOf, type ModeClass } from '../awards';
import { bandOf } from '../bands';
import type { Qso } from './qso';

export const STAT_BANDS = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2'];
const US_DXCC = new Set([291, 6, 110]);
export type Confirmed = (q: Qso) => boolean;
type DxccOf = (call: string) => { dxcc: number; name: string; continent: string } | null;

export interface Overview {
  qsos: number; calls: number; days: number;
  byClass: Record<'CW' | 'PHONE' | 'DIGITAL', number>;
  byBand: { band: string; n: number }[];
  byMonth: { month: string; n: number }[];
  busiest: { date: string; n: number } | null;
  farthest: { q: Qso; miles: number } | null;
  confirmed: number;
}
export function overview(list: Qso[], confirmed: Confirmed, miles: (q: Qso) => number | null): Overview {
  const calls = new Set<string>(), days = new Map<string, number>(), bands = new Map<string, number>(), months = new Map<string, number>();
  const byClass = { CW: 0, PHONE: 0, DIGITAL: 0 };
  let farthest: Overview['farthest'] = null, conf = 0;
  for (const q of list) {
    calls.add(q.call.toUpperCase());
    const d = q.timeOn.slice(0, 10);
    days.set(d, (days.get(d) ?? 0) + 1);
    months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
    const b = bandOf(q.freqHz)?.name;
    if (b) bands.set(b, (bands.get(b) ?? 0) + 1);
    byClass[modeClassOf(q.mode)]++;
    const m = miles(q);
    if (m !== null && (!farthest || m > farthest.miles)) farthest = { q, miles: m };
    if (confirmed(q)) conf++;
  }
  const busiest = [...days].sort((a, b) => b[1] - a[1])[0];
  const now = new Date();
  const byMonth = Array.from({ length: 12 }, (_, i) => {
    const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7);
    return { month: t, n: months.get(t) ?? 0 };
  });
  return {
    qsos: list.length, calls: calls.size, days: days.size, byClass,
    byBand: STAT_BANDS.filter((b) => bands.has(b)).map((b) => ({ band: b, n: bands.get(b)! })).concat([...bands].filter(([b]) => !STAT_BANDS.includes(b)).map(([band, n]) => ({ band, n }))),
    byMonth, busiest: busiest ? { date: busiest[0], n: busiest[1] } : null, farthest, confirmed: conf,
  };
}

export interface ProgramStats {
  sig: string;
  goal: number;
  activated: Map<string, { days: number; valid: number; qsos: number; last: string }>; // ref → activations
  hunted: Map<string, { qsos: number; first: string }>;
  p2p: number;
}
/** Per program: references you activated (valid = enough QSOs in a UTC day) and references you hunted. */
export function programStats(list: Qso[]): ProgramStats[] {
  const out = new Map<string, ProgramStats>();
  const get = (sig: string) => out.get(sig) ?? out.set(sig, { sig, goal: ACT_GOALS[sig] ?? 10, activated: new Map(), hunted: new Map(), p2p: 0 }).get(sig)!;
  const days = new Map<string, number>(); // sig|ref|date → qsos
  for (const q of list) {
    const d = q.timeOn.slice(0, 10);
    const mine = actsOf(q);
    for (const a of mine) { const k = `${a.sig}|${a.ref.toUpperCase()}|${d}`; days.set(k, (days.get(k) ?? 0) + 1); }
    if (q.theirRef) {
      const p = get(q.theirSig || 'POTA');
      if (mine.length) p.p2p++;
      for (const r of q.theirRef.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)) {
        const h = p.hunted.get(r);
        if (h) h.qsos++; else p.hunted.set(r, { qsos: 1, first: d });
      }
    }
  }
  for (const [k, n] of days) {
    const [sig, ref, date] = k.split('|');
    const p = get(sig);
    const a = p.activated.get(ref) ?? { days: 0, valid: 0, qsos: 0, last: '' };
    a.days++; a.qsos += n; if (n >= p.goal) a.valid++; if (date > a.last) a.last = date;
    p.activated.set(ref, a);
  }
  return [...out.values()].sort((a, b) => (b.activated.size + b.hunted.size) - (a.activated.size + a.hunted.size));
}

export interface Cell { worked: boolean; confirmed: boolean }
export interface StateGrid { states: Map<string, Map<string, Cell>>; worked: Set<string>; confirmed: Set<string> }
/** Worked All States by band: state → band → worked/confirmed. `mode` limits to CW, phone or digital. */
export function stateGrid(list: Qso[], confirmed: Confirmed, dxccOf: DxccOf, mode: ModeClass = ''): StateGrid {
  const states = new Map<string, Map<string, Cell>>(US_STATES.map((s) => [s, new Map()]));
  const worked = new Set<string>(), conf = new Set<string>();
  for (const q of list) {
    if (mode && modeClassOf(q.mode) !== mode) continue;
    const st = (q.state ?? '').toUpperCase().trim();
    if (!states.has(st)) continue;
    const ent = q.dxcc ?? dxccOf(q.call)?.dxcc;
    if (ent && !US_DXCC.has(ent)) continue;
    const b = bandOf(q.freqHz)?.name ?? '?';
    const c = confirmed(q);
    const cell = states.get(st)!.get(b) ?? { worked: false, confirmed: false };
    cell.worked = true; cell.confirmed ||= c;
    states.get(st)!.set(b, cell);
    worked.add(st); if (c) conf.add(st);
  }
  return { states, worked, confirmed: conf };
}

export interface DxccRow { dxcc: number; name: string; continent: string; bands: Map<string, Cell>; first: string; confirmed: boolean }
export function dxccTable(list: Qso[], confirmed: Confirmed, dxccOf: DxccOf, mode: ModeClass = ''): DxccRow[] {
  const rows = new Map<number, DxccRow>();
  for (const q of [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn))) {
    if (mode && modeClassOf(q.mode) !== mode) continue;
    const info = dxccOf(q.call);
    const ent = q.dxcc ?? info?.dxcc;
    if (!ent) continue;
    const r = rows.get(ent) ?? { dxcc: ent, name: info?.dxcc === ent ? info.name : q.country ?? `DXCC ${ent}`, continent: info?.continent ?? '', bands: new Map(), first: q.timeOn.slice(0, 10), confirmed: false };
    const b = bandOf(q.freqHz)?.name ?? '?';
    const c = confirmed(q);
    const cell = r.bands.get(b) ?? { worked: false, confirmed: false };
    cell.worked = true; cell.confirmed ||= c;
    r.bands.set(b, cell); r.confirmed ||= c;
    rows.set(ent, r);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** For an event: each station and the band/mode combinations worked inside the event's dates. */
export function eventDetail(calls: string[], start: string, end: string, list: Qso[], match: (pattern: string, call: string) => boolean): { call: string; contacts: { band: string; mode: string; date: string }[] }[] {
  const uniq = [...new Set(calls.map((c) => c.toUpperCase()))];
  return uniq.map((p) => ({
    call: p,
    contacts: list.filter((q) => { const d = q.timeOn.slice(0, 10); return d >= start && d <= end && match(p, q.call.toUpperCase()); })
      .map((q) => ({ band: bandOf(q.freqHz)?.name ?? '?', mode: q.mode, date: q.timeOn.slice(0, 10) }))
      .filter((x, i, a) => a.findIndex((y) => y.band === x.band && y.mode === x.mode) === i),
  }));
}
