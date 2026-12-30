// The figures for an event or contest you took part in: shown while editing it (progress) and when it ends (wrap-up).
import { bandOf } from './bands';
import { theirActs } from './refs/newref';
import type { Qso } from './log/qso';

export interface WrapStats {
  qsos: number;
  calls: number;
  bands: string[];
  modes: string[];
  countries: number;
  states: string[];
  /** Their references per program (parks, summits…). */
  refs: { sig: string; n: number }[];
  /** The busiest clock hour (UTC) and its QSOs. */
  bestHour: { at: string; n: number } | null;
  first: string; last: string;
}

const BAND_ORDER = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '1.25', '70c'];
export function wrapStats(list: Qso[], countryOf: (call: string) => number | null = () => null): WrapStats {
  const sorted = [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn));
  const bands = new Set<string>(), modes = new Set<string>(), countries = new Set<number>(), states = new Set<string>(), calls = new Set<string>();
  const refs = new Map<string, Set<string>>();
  const hours = new Map<string, number>();
  for (const q of sorted) {
    calls.add(q.call.toUpperCase());
    const b = bandOf(q.freqHz)?.name; if (b) bands.add(b);
    if (q.mode) modes.add(q.mode);
    const c = q.dxcc ?? countryOf(q.call); if (c) countries.add(c);
    if (q.state) states.add(q.state.toUpperCase());
    for (const a of theirActs(q)) { if (!refs.has(a.sig)) refs.set(a.sig, new Set()); refs.get(a.sig)!.add(a.ref); }
    const h = q.timeOn.slice(0, 13); hours.set(h, (hours.get(h) ?? 0) + 1);
  }
  let best: { at: string; n: number } | null = null;
  for (const [at, n] of hours) if (!best || n > best.n) best = { at: `${at}:00Z`, n };
  return {
    qsos: sorted.length, calls: calls.size,
    bands: [...bands].sort((a, b) => BAND_ORDER.indexOf(a) - BAND_ORDER.indexOf(b)), modes: [...modes].sort(),
    countries: countries.size, states: [...states].sort(),
    refs: [...refs].map(([sig, s]) => ({ sig, n: s.size })).sort((a, b) => b.n - a.n),
    bestHour: best, first: sorted[0]?.timeOn ?? '', last: sorted.at(-1)?.timeOn ?? '',
  };
}

/** "2 d 4 h" / "3 h 10 min" / "12 min". */
export function timeLeft(ms: number): string {
  if (ms <= 0) return '';
  const m = Math.round(ms / 60_000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  return d ? `${d} d ${h} h` : h ? `${h} h ${mi} min` : `${mi} min`;
}

/** The figures as short lines (the progress block, the wrap-up window and its picture). */
export function wrapLines(s: WrapStats): string[] {
  if (!s.qsos) return ['No QSOs yet.'];
  const out = [`${s.qsos} QSO${s.qsos === 1 ? '' : 's'} with ${s.calls} station${s.calls === 1 ? '' : 's'}`];
  if (s.bands.length) out.push(`Bands: ${s.bands.map((b) => (b === '70c' ? '70 cm' : `${b} m`)).join(', ')}`);
  if (s.modes.length) out.push(`Modes: ${s.modes.join(', ')}`);
  const where = [s.countries ? `${s.countries} countr${s.countries === 1 ? 'y' : 'ies'}` : '', s.states.length ? `${s.states.length} state${s.states.length === 1 ? '' : 's'}` : '',
    ...s.refs.map((r) => `${r.n} ${r.sig} reference${r.n === 1 ? '' : 's'}`)].filter(Boolean);
  if (where.length) out.push(`Worked: ${where.join(', ')}`);
  if (s.bestHour && s.qsos > 1) out.push(`Best hour: ${s.bestHour.n} QSOs from ${s.bestHour.at.slice(11, 16)} UTC on ${s.bestHour.at.slice(0, 10)}`);
  return out;
}
