// The contest engine: dupes, multipliers, points, score, rate and the operating-time rules, from a contest's rules
// (rules.ts) and its QSOs. Pure functions over the log, so the contest bar, the spots and the tests share them.
import { modeClassOf } from '../awards';
import { bandOf } from '../bands';
import { dxccOf } from '../dxcc';
import { distanceMiles, gridToLatLon } from '../geo';
import type { Qso } from '../log/qso';
import { SECTIONS, fieldsFor, multsFor, stateProvOf, type ContestRules, type ExchField, type Mult, type Points, type Scope } from './rules';
import { wpxPrefix } from './wpx';

export interface Me { call: string; grid: string; state: string }
/** USA, Canada, Alaska, Hawaii: "W/VE" in the ARRL and CQ rules. */
const W_VE = new Set([291, 1, 6, 110]);

export type ModeGroup = 'CW' | 'PH' | 'DG';
export const modeGroup = (mode: string): ModeGroup => { const c = modeClassOf(mode); return c === 'CW' ? 'CW' : c === 'PHONE' ? 'PH' : 'DG'; };
export const bandName = (hz: number) => bandOf(hz)?.name ?? '?';
const scopeKey = (s: Scope, hz: number, mode: string) =>
  s === 'band' ? bandName(hz) : s === 'bandmode' ? `${bandName(hz)}${modeGroup(mode)}` : s === 'bandsubmode' ? `${bandName(hz)}${mode.toUpperCase()}` : s === 'mode' ? modeGroup(mode) : '';

// ---- The exchange ----
/** A QSO's received exchange split into the contest's fields (optional fields may be missing). */
export function splitExch(fields: ExchField[], srx: string | undefined): string[] {
  const toks = (srx ?? '').trim().toUpperCase().split(/\s+/).filter(Boolean);
  const out = fields.map(() => '');
  // More tokens than fields: the extra go in the last field.
  toks.forEach((t, i) => { const k = Math.min(i, fields.length - 1); out[k] = out[k] ? `${out[k]} ${t}` : t; });
  return out;
}
export const joinExch = (vals: string[]) => vals.map((v) => v.trim().toUpperCase()).filter(Boolean).join(' ');

/** What the exchange tells us about the station, for the logbook: state, grid, name, zones. */
export function exchToQso(fields: ExchField[], vals: string[]): Partial<Qso> {
  const out: Partial<Qso> = {};
  fields.forEach((f, i) => {
    const v = (vals[i] ?? '').trim().toUpperCase();
    if (!v) return;
    if (['state', 'stateprov', 'nrOrState', 'stateOrZone', 'qth', 'nrOrQth'].includes(f.kind) && stateProvOf(v)) out.state = stateProvOf(v);
    if (f.kind === 'grid' && /^[A-R]{2}\d{2}/.test(v)) out.grid = v.slice(0, 4);
    if (f.kind === 'name') out.name = v.charAt(0) + v.slice(1).toLowerCase();
    if ((f.kind === 'zone' || f.kind === 'stateOrZone') && /^\d{1,2}$/.test(v)) out.cqz = Number(v);
    if (f.kind === 'itu' && /^\d{1,2}$/.test(v)) out.ituz = Number(v);
  });
  return out;
}

// ---- Dupes ----
/** The contest's QSOs since it started. To the minute: the log bar logs whole minutes, so a QSO in the first minute
 *  (06:16:00) is still "since" a start at 06:16:40. */
export const contestQsos = (log: Qso[], contestId: string, since: string) =>
  log.filter((q) => q.timeOn >= since.slice(0, 16) && (!contestId || q.contestId === contestId)).sort((a, b) => a.timeOn.localeCompare(b.timeOn));
/** The earlier QSO that makes this one a dupe under the contest's rule. */
export function findDupe(scope: Scope, list: Qso[], call: string, freqHz: number, mode: string): Qso | undefined {
  const c = call.trim().toUpperCase(), k = scopeKey(scope, freqHz, mode);
  return list.find((q) => q.call.toUpperCase() === c && scopeKey(scope, q.freqHz, q.mode) === k);
}

// ---- Multipliers ----
/** The value a QSO gives for one multiplier kind ('' = none). Uses the exchange and the callsign. */
function multValue(m: Mult, q: Qso, fields: ExchField[], me: Me): string {
  const vals = splitExch(fields, q.srx);
  const byKind = (...kinds: string[]) => { const i = fields.findIndex((f) => kinds.includes(f.kind)); return i >= 0 ? (vals[i] ?? '') : ''; };
  const dx = dxccOf(q.call);
  const mine = dxccOf(me.call);
  if (m.notOwnDxcc && dx && mine && dx.dxcc === mine.dxcc) return '';
  switch (m.kind) {
    case 'wpx': return wpxPrefix(q.call);
    case 'dxcc': return dx ? String(dx.dxcc) : '';
    case 'dxccNotWVE': return dx && !W_VE.has(dx.dxcc) ? String(dx.dxcc) : '';
    case 'naDxcc': return dx && dx.continent === 'NA' && !W_VE.has(dx.dxcc) ? String(dx.dxcc) : '';
    case 'stateprov': { const v = stateProvOf(byKind('stateprov', 'state', 'nrOrState', 'stateOrZone', 'qth', 'nrOrQth')); return v || (W_VE.has(dx?.dxcc ?? 0) ? stateProvOf(q.state ?? '') : ''); }
    case 'state': { const v = stateProvOf(byKind('state', 'stateprov', 'qth')); return v.length === 2 && !['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'].includes(v) ? v : ''; }
    case 'section': { const v = byKind('section', 'sectionOrDx').toUpperCase(); return SECTIONS.has(v) ? v : ''; }
    case 'grid4': { const v = byKind('grid').toUpperCase() || (q.grid ?? '').toUpperCase(); return /^[A-R]{2}\d{2}/.test(v) ? v.slice(0, 4) : ''; }
    case 'grid2': { const v = byKind('grid').toUpperCase() || (q.grid ?? '').toUpperCase(); return /^[A-R]{2}/.test(v) ? v.slice(0, 2) : ''; }
    case 'zone': { const v = byKind('zone', 'stateOrZone'); return /^\d{1,2}$/.test(v) ? String(Number(v)) : q.cqz ? String(q.cqz) : ''; }
    case 'itu': return byKind('itu').toUpperCase();
    case 'qth': return byKind('qth', 'nrOrQth').toUpperCase();
    case 'iota': return byKind('iota').toUpperCase().replace(/^([A-Z]{2})-?(\d{3})$/, '$1-$2');
    case 'call': return q.call.toUpperCase();
    case 'bandmode': return `${bandName(q.freqHz)} m ${modeGroup(q.mode)}`;
    default: return '';
  }
}
/** The multiplier keys a QSO counts for ("Prefixes|20|K7"…), one per multiplier kind it gives. */
export function multKeys(rules: ContestRules, q: Qso, me: Me): { key: string; label: string; value: string }[] {
  const fields = fieldsFor(rules, me.state);
  return multsFor(rules, me.state).flatMap((m) => {
    const v = multValue(m, q, fields, me);
    return v ? [{ key: `${m.label}|${scopeKey(m.scope, q.freqHz, q.mode)}|${v}`, label: m.label, value: m.kind === 'dxcc' || m.kind === 'dxccNotWVE' || m.kind === 'naDxcc' ? (dxccOf(q.call)?.name ?? v) : v }] : [];
  });
}
/** The multipliers a QSO not logged yet would add (the contest bar's NEW MULT, and the spots' colour). */
export function newMults(rules: ContestRules, list: Qso[], cand: Qso, me: Me): { label: string; value: string }[] {
  const have = new Set(list.flatMap((q) => multKeys(rules, q, me).map((x) => x.key)));
  return multKeys(rules, cand, me).filter((x) => !have.has(x.key)).map(({ label, value }) => ({ label, value }));
}

// ---- Points ----
/** ITU zone of a US state, roughly (IARU scoring). */
const ITU6 = new Set(['WA', 'OR', 'CA', 'NV', 'ID', 'UT', 'AZ', 'MT']);
const ITU7 = new Set(['ND', 'SD', 'NE', 'KS', 'OK', 'TX', 'CO', 'NM', 'WY', 'MN', 'IA', 'MO', 'AR', 'LA']);
const myItu = (me: Me) => { const s = me.state.toUpperCase(); return ITU6.has(s) ? 6 : ITU7.has(s) ? 7 : /^[A-Z]{2}$/.test(s) && stateProvOf(s) && s.length === 2 ? 8 : 0; };
const gridKm = (a: string, b: string) => {
  const pa = gridToLatLon(a.slice(0, 4)), pb = gridToLatLon(b.slice(0, 4));
  return pa && pb ? distanceMiles(pa, pb) * 1.609344 : null;
};
const lowBand = (hz: number) => hz < 10_000_000;

/** QSO points under the contest's rule (null = can't tell yet, e.g. the country data isn't loaded). */
export function qsoPoints(p: Points, q: Qso, fields: ExchField[], me: Me): number | null {
  const dx = dxccOf(q.call), mine = dxccOf(me.call);
  const sameCountry = dx && mine ? dx.dxcc === mine.dxcc : null;
  const sameCont = dx && mine ? dx.continent === mine.continent : null;
  switch (p.t) {
    case 'fixed': return p.n;
    case 'bymode': { const g = modeGroup(q.mode); return g === 'CW' ? p.cw : g === 'PH' ? p.ph : p.dg; }
    case 'dxcc': return sameCountry === null ? null : sameCountry ? p.same : p.other;
    case 'cqww': return sameCountry === null ? null : sameCountry ? 0 : sameCont ? (mine!.continent === 'NA' ? 2 : 1) : 3;
    case 'cqwwrtty': return sameCountry === null ? null : sameCountry ? 1 : sameCont ? 2 : 3;
    case 'cqwpx': {
      if (sameCountry === null) return null;
      if (sameCountry) return 1;
      if (!sameCont) return lowBand(q.freqHz) ? 6 : 3;
      if (mine!.continent === 'NA') return lowBand(q.freqHz) ? 4 : 2;
      return lowBand(q.freqHz) ? 2 : 1;
    }
    case 'cq160': return sameCountry === null ? null : sameCountry ? 2 : sameCont ? 5 : 10;
    case 'arrl160': return dx ? (W_VE.has(dx.dxcc) ? 2 : 5) : null;
    case 'iaru': {
      const v = splitExch(fields, q.srx)[0] ?? '';
      if (/^[A-Z]/.test(v)) return 1; // a society's HQ station
      const mz = myItu(me);
      if (mz && Number(v) === mz) return 1;
      return sameCont === null ? null : sameCont ? 3 : 5;
    }
    case 'distance': case 'wwdigi': {
      const g = (splitExch(fields, q.srx).find((v) => /^[A-R]{2}\d{2}/.test(v)) ?? q.grid ?? '').toUpperCase();
      if (!g || !me.grid) return null;
      if (g.slice(0, 4) === me.grid.slice(0, 4).toUpperCase()) return p.t === 'distance' ? p.same : 1;
      const km = gridKm(me.grid, g);
      if (km === null) return null;
      return p.t === 'distance' ? Math.round(km) : 1 + Math.floor(km / 3000);
    }
    case 'vhf': { const b = bandName(q.freqHz); return ['6', '2'].includes(b) ? 1 : ['1.25', '70c', '222', '432'].includes(b) ? 2 : ['33c', '23c', '902', '1296'].includes(b) ? 3 : 4; }
    default: return null;
  }
}

export interface Score {
  qsos: number; dupes: number; points: number;
  mults: number; multsBy: { label: string; n: number }[];
  /** points × multipliers (points alone for contests without multipliers); null when the contest has no scoring here. */
  score: number | null;
  /** Points couldn't be worked out for some QSOs yet (country data loading, no grid). */
  unknown: number;
}
export function score(rules: ContestRules, list: Qso[], me: Me): Score {
  const fields = fieldsFor(rules, me.state);
  const seen: Qso[] = [];
  const multSet = new Map<string, string>();
  let dupes = 0, points = 0, unknown = 0;
  for (const q of list) {
    if (findDupe(rules.dupe, seen, q.call, q.freqHz, q.mode)) { dupes++; continue; }
    seen.push(q);
    if (rules.points) { const p = qsoPoints(rules.points, q, fields, me); if (p === null) unknown++; else points += p; }
    for (const m of multKeys(rules, q, me)) multSet.set(m.key, m.label);
  }
  const by = new Map<string, number>();
  for (const l of multSet.values()) by.set(l, (by.get(l) ?? 0) + 1);
  const mults = multSet.size;
  const hasMults = multsFor(rules, me.state).length > 0;
  return { qsos: seen.length, dupes, points, mults, multsBy: [...by].map(([label, n]) => ({ label, n })),
    score: rules.points ? (hasMults ? points * mults : points) : null, unknown };
}

// ---- Rate, band changes, operating time ----
/** QSOs per hour over the last `minutes`. */
export const rate = (list: Qso[], now: number, minutes: number) =>
  Math.round(list.filter((q) => now - Date.parse(q.timeOn) <= minutes * 60_000 && Date.parse(q.timeOn) <= now).length * 60 / minutes);

/** Since when you've been on the band (or band and mode) of the last QSO: the first QSO of the current run there. */
export function stint(list: Qso[], scope: 'band' | 'bandmode'): { at: string; since: number } | null {
  if (!list.length) return null;
  // Band and mode: the mode by name (PRO DIGI: moving from RTTY to PSK63 is a change too).
  const k = (q: Qso) => (scope === 'band' ? bandName(q.freqHz) : `${bandName(q.freqHz)} ${q.mode.toUpperCase()}`);
  const last = k(list[list.length - 1]);
  let i = list.length - 1;
  while (i > 0 && k(list[i - 1]) === last) i--;
  return { at: last, since: Date.parse(list[i].timeOn) };
}
/** A warning when logging on another band now breaks the contest's minimum time on a band ('' = fine). */
export function bandChangeWarning(rules: ContestRules, list: Qso[], freqHz: number, mode: string, now: number): string {
  const r = rules.minOnBand;
  if (!r) return '';
  const s = stint(list, r.scope);
  if (!s) return '';
  const here = r.scope === 'band' ? bandName(freqHz) : `${bandName(freqHz)} ${mode.toUpperCase()}`;
  if (here === s.at) return '';
  const mins = (now - s.since) / 60_000;
  if (mins >= r.minutes) return '';
  const left = Math.ceil(r.minutes - mins);
  return `On ${s.at.replace(/^(\S+)/, '$1 m')} for ${Math.floor(mins)} min: this contest wants ${r.minutes} min on a ${r.scope === 'band' ? 'band' : 'band and mode'} before changing (${left} min to go; ${r.penalty}).`;
}
/** Operating time so far: from the first QSO to the last, less the off times (gaps of at least minOff minutes). */
export function opTime(list: Qso[], minOff: number): { onMin: number; offs: number } {
  let onMs = 0, offs = 0;
  for (let i = 1; i < list.length; i++) {
    const gap = Date.parse(list[i].timeOn) - Date.parse(list[i - 1].timeOn);
    if (gap >= minOff * 60_000) offs++; else onMs += gap;
  }
  return { onMin: Math.round(onMs / 60_000), offs };
}
/** The bands (and modes) a call was worked on in this contest: "40 CW, 20 CW". */
export function workedOn(list: Qso[], call: string): string[] {
  const c = call.trim().toUpperCase();
  return [...new Set(list.filter((q) => q.call.toUpperCase() === c).map((q) => `${bandName(q.freqHz)} ${modeGroup(q.mode) === 'PH' ? 'SSB' : modeGroup(q.mode) === 'DG' ? q.mode : 'CW'}`))];
}
