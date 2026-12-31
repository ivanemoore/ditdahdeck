// FT8 hunting: what's interesting in a decode, and which CQ to answer automatically.
import type { DxccInfo } from '../dxcc';
import { newRefLabel } from '../refs/newref';
import type { Parsed } from './messages';

export type HuntMode = 'off' | 'any' | 'dx' | 'activators' | 'newrefs' | 'grids' | 'countries' | 'custom';
export const HUNT_MODES: { id: HuntMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'any', label: 'Anyone' },
  { id: 'dx', label: 'DX' },
  { id: 'activators', label: 'Activators' },
  { id: 'newrefs', label: 'New references' },
  { id: 'grids', label: 'New grids' },
  { id: 'countries', label: 'New countries' },
  { id: 'custom', label: 'Custom…' },
];

/** Custom hunt: a CQ is answered if it matches ANY ticked rule or list (and none of the excludes). */
export interface CustomHunt {
  newDxcc: boolean; newDxccBand: boolean; newGrid: boolean; newGridBand: boolean; newCall: boolean;
  activators: boolean; program: string; dx: boolean;
  /** Activators at a reference (park, summit…) you haven't worked, even if you've worked the station before. */
  newRefs?: boolean;
  calls: string;      // callsigns, * wildcard (VK*, */P)
  countries: string;  // DXCC names or prefixes (Japan, JA, VK)
  grids: string;      // grid squares or fields (FN31, FN, PM9*)
  continents: string; // EU AS OC …
  notWorkedBand: boolean; // skip stations already worked on this band
  minSnr: number | null;
}
export const DEFAULT_CUSTOM_HUNT: CustomHunt = {
  newDxcc: true, newDxccBand: false, newGrid: false, newGridBand: false, newCall: false,
  activators: false, newRefs: false, program: '', dx: false, calls: '', countries: '', grids: '', continents: '', notWorkedBand: true, minSnr: null,
};
const words = (t: string) => t.toUpperCase().split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
const wild = (pat: string) => new RegExp(`^${pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

/** Which part of a custom hunt a CQ matched (null = none). Used for matching and to rank candidates. */
export function customMatch(p: Parsed, ctx: HuntCtx, h: CustomHunt, snr?: number): string | null {
  if (!p.from) return null;
  const call = p.from.toUpperCase();
  if (h.minSnr !== null && snr !== undefined && snr < h.minSnr) return null;
  // A new reference counts even from a station you've worked: it's a different park (summit…) this time.
  if (h.newRefs && atNewRef(p, ctx, h.program)) return 'newref';
  if (h.notWorkedBand && ctx.workedCallsBand?.has(call)) return null;
  const d = ctx.dxccOf(call);
  const g4 = p.grid?.slice(0, 4).toUpperCase();
  if (words(h.calls).some((w) => wild(w).test(call))) return 'call';
  if (d && words(h.countries).some((w) => d.name.toUpperCase() === w || d.name.toUpperCase().startsWith(w) || (d.prefix ?? '').toUpperCase() === w || call.startsWith(w))) return 'country';
  if (g4 && words(h.grids).some((w) => wild(w.includes('*') ? w : `${w}*`).test(g4))) return 'grid';
  if (d && words(h.continents).includes(d.continent)) return 'continent';
  if (h.newDxcc && d && !ctx.workedDxcc.has(d.dxcc)) return 'newdxcc';
  if (h.newDxccBand && d && ctx.workedDxccBand && !ctx.workedDxccBand.has(d.dxcc)) return 'newdxccband';
  if (h.newGrid && g4 && !ctx.workedGrids.has(g4)) return 'newgrid';
  if (h.newGridBand && g4 && ctx.workedGridsBand && !ctx.workedGridsBand.has(g4)) return 'newgridband';
  if (h.activators) { const a = activation(p, ctx); if (a && (!h.program || a.sig === h.program)) return 'activator'; }
  if (h.dx && d && ctx.me && d.dxcc !== ctx.me.dxcc) return 'dx';
  if (h.newCall && ctx.workedCalls && !ctx.workedCalls.has(call)) return 'newcall';
  return null;
}

/** FT8 CQ words that mean "I'm activating …" */
export const PROGRAM_WORDS: Record<string, string> = { POTA: 'POTA', SOTA: 'SOTA', WWFF: 'WWFF', HOTA: 'HOTA', GMA: 'GMA', HEMA: 'HEMA', BOTA: 'WWBOTA', IOTA: 'IOTA', USI: 'USI', TOTA: 'Towers' };
const CONTINENTS = new Set(['NA', 'SA', 'EU', 'AS', 'AF', 'OC', 'AN']);

export interface HuntCtx {
  myCall: string;
  myState?: string;
  me: DxccInfo | null;
  dxccOf: (call: string) => DxccInfo | null;
  /** Already worked on this band today (any mode for "activators" counts per ref upstream). */
  workedToday: (call: string) => boolean;
  workedGrids: Set<string>;
  workedDxcc: Set<number>;
  /** Worked ever (any band), and on the current band (any date): for colours and notes. */
  workedCalls?: Set<string>;
  workedCallsBand?: Set<string>;
  workedGridsBand?: Set<string>;
  workedDxccBand?: Set<number>;
  band?: string;
  activatorOf: (call: string) => { sig: string; refs: string[] } | undefined;
  /** A reference you haven't worked, any program (POTA, SOTA, WWFF…). */
  isNewRef?: (ref: string, sig: string) => boolean;
  /** Worked before, but not on this band in digital modes (POTA's band-mode awards). */
  isNewRefBandMode?: (ref: string, sig: string) => boolean;
  program: string; // '' = any program
  custom?: CustomHunt;
}

export interface Tag { kind: 'newdxcc' | 'newdxccband' | 'newgrid' | 'newgridband' | 'act' | 'dx' | 'worked' | 'newcall' | 'wkdband' | 'wkd' | 'newref'; text: string }

/** The program a station is activating, from its CQ word or the spot feed. */
export function activation(p: Parsed, ctx: HuntCtx): { sig: string; refs: string[] } | undefined {
  if (!p.from) return undefined;
  const spot = ctx.activatorOf(p.from);
  if (spot) return spot;
  if (p.kind === 'CQ' && p.cqMod && PROGRAM_WORDS[p.cqMod]) return { sig: PROGRAM_WORDS[p.cqMod], refs: [] };
  return undefined;
}

export function tagsFor(p: Parsed, ctx: HuntCtx): Tag[] {
  if (!p.from || p.from === ctx.myCall) return [];
  const out: Tag[] = [];
  const d = ctx.dxccOf(p.from);
  const act = activation(p, ctx);
  if (act) {
    out.push({ kind: 'act', text: `${act.sig}${act.refs.length ? ` ${act.refs.join(',')}` : ''}` });
    if (ctx.isNewRef && act.refs.some((r) => ctx.isNewRef!(r, act.sig))) out.push({ kind: 'newref', text: newRefLabel(act.sig) });
    else if (ctx.isNewRefBandMode && ctx.band && act.refs.some((r) => ctx.isNewRefBandMode!(r, act.sig))) out.push({ kind: 'newref', text: `NEW ${ctx.band}m digi` });
  }
  const b = ctx.band ? `${ctx.band}m` : 'band';
  if (d && !ctx.workedDxcc.has(d.dxcc)) out.push({ kind: 'newdxcc', text: 'NEW DXCC' });
  else if (d && ctx.workedDxccBand && !ctx.workedDxccBand.has(d.dxcc)) out.push({ kind: 'newdxccband', text: `DXCC ${b}` });
  const g4 = p.grid?.slice(0, 4).toUpperCase();
  if (g4 && !ctx.workedGrids.has(g4)) out.push({ kind: 'newgrid', text: 'NEW GRID' });
  else if (g4 && ctx.workedGridsBand && !ctx.workedGridsBand.has(g4)) out.push({ kind: 'newgridband', text: `GRID ${b}` });
  if (ctx.workedCalls) {
    if (!ctx.workedCalls.has(p.from)) out.push({ kind: 'newcall', text: 'NEW CALL' });
    else if (ctx.workedCallsBand?.has(p.from)) out.push({ kind: 'wkdband', text: `B4 ${b}` });
    else out.push({ kind: 'wkd', text: 'WKD' });
  }
  if (ctx.workedToday(p.from)) out.push({ kind: 'worked', text: 'worked' });
  return out;
}

/** Respect directed CQs: CQ DX, CQ NA/EU…, CQ <state>, contests. */
export function cqIsForMe(p: Parsed, ctx: HuntCtx): boolean {
  const m = p.cqMod;
  if (!m) return true;
  if (PROGRAM_WORDS[m]) return true;
  const them = p.from ? ctx.dxccOf(p.from) : null;
  if (m === 'DX') return !them || !ctx.me || (them.continent !== ctx.me.continent && them.dxcc !== ctx.me.dxcc);
  if (CONTINENTS.has(m)) return !ctx.me || ctx.me.continent === m;
  if (ctx.myState && m === ctx.myState.toUpperCase()) return true;
  return false; // TEST, FD, RU, WW, other state/region words: leave to the operator
}

export function matches(mode: HuntMode, p: Parsed, ctx: HuntCtx): boolean {
  if (mode === 'off' || p.kind !== 'CQ' || !p.from || p.from === ctx.myCall) return false;
  const d = ctx.dxccOf(p.from);
  switch (mode) {
    case 'any': return true;
    case 'dx': return !!d && !!ctx.me && d.dxcc !== ctx.me.dxcc;
    case 'activators': { const a = activation(p, ctx); return !!a && (!ctx.program || a.sig === ctx.program); }
    case 'newrefs': return atNewRef(p, ctx, ctx.program);
    case 'grids': return !!p.grid && !ctx.workedGrids.has(p.grid.slice(0, 4).toUpperCase());
    case 'countries': return !!d && !ctx.workedDxcc.has(d.dxcc);
    case 'custom': return !!ctx.custom && customMatch(p, ctx, ctx.custom) !== null;
    default: return false;
  }
}

/** At a reference you haven't worked (any program, or the hunt's). */
function atNewRef(p: Parsed, ctx: HuntCtx, program: string): boolean {
  const a = activation(p, ctx);
  return !!a && !!ctx.isNewRef && (!program || a.sig === program) && a.refs.some((r) => ctx.isNewRef!(r, a.sig));
}
/**
 * Already worked today on this band, so not to be called again: unless the hunt is for new references and they're
 * at one now (an activator who has moved on to a second park counts again, as it does for the award).
 */
export function doneToday(p: Parsed, mode: HuntMode, ctx: HuntCtx): boolean {
  if (!p.from || !ctx.workedToday(p.from)) return false;
  if (mode === 'newrefs' && atNewRef(p, ctx, ctx.program)) return false;
  if (mode === 'custom' && ctx.custom?.newRefs && atNewRef(p, ctx, ctx.custom.program)) return false;
  return true;
}

export interface Candidate<T> { p: Parsed; snr: number; item: T }

/** Best CQ to answer: matches the hunt, is for me, not worked today, not recently given up on. */
export function pickTarget<T>(cands: Candidate<T>[], mode: HuntMode, ctx: HuntCtx, skip: Set<string>): Candidate<T> | null {
  const ok = cands.filter((c) => matches(mode, c.p, ctx) && cqIsForMe(c.p, ctx) && !doneToday(c.p, mode, ctx) && !skip.has(c.p.from!)
    && (mode !== 'custom' || !ctx.custom || customMatch(c.p, ctx, ctx.custom, c.snr) !== null));
  if (!ok.length) return null;
  const score = (c: Candidate<T>) => {
    const d = ctx.dxccOf(c.p.from!);
    let s = c.snr;
    // Custom hunt: stations named in your lists come first.
    if (mode === 'custom' && ctx.custom) { const m = customMatch(c.p, ctx, ctx.custom, c.snr); if (m === 'call' || m === 'country' || m === 'grid' || m === 'continent') s += 200; else if (m === 'newref') s += 150; }
    if (d && !ctx.workedDxcc.has(d.dxcc)) s += 100;
    if (c.p.grid && !ctx.workedGrids.has(c.p.grid.slice(0, 4).toUpperCase())) s += 50;
    return s;
  };
  return ok.sort((a, b) => score(b) - score(a))[0];
}

/** Band activity "Only show" choices (combined as OR) and "Hide worked". */
export type BandOnly = 'newdxcc' | 'newgrid' | 'newband' | 'act' | 'newref';
export const BAND_ONLY: { id: BandOnly; label: string; title: string }[] = [
  { id: 'newdxcc', label: 'New DXCC', title: 'Countries you haven\'t worked (NEW DXCC)' },
  { id: 'newgrid', label: 'New grids', title: 'Grid squares you haven\'t worked (NEW GRID)' },
  { id: 'newband', label: 'New on this band', title: 'Stations, countries or grids you haven\'t worked on this band' },
  { id: 'act', label: 'Activators', title: 'Stations activating a park, summit… (from the spots or their CQ word)' },
  { id: 'newref', label: 'New references', title: 'Activators at a park, summit… you haven\'t worked (NEW PARK, NEW SUMMIT…)' },
];
export type HideWorked = 'off' | 'any' | 'band';
/** Whether a decode passes the Band activity filters (stations calling you are shown by the caller regardless). */
export function passesBandFilter(tags: Tag[], only: BandOnly[], hide: HideWorked): boolean {
  const has = (k: Tag['kind']) => tags.some((t) => t.kind === k);
  if (hide === 'any' && (has('wkd') || has('wkdband') || has('worked'))) return false;
  if (hide === 'band' && (has('wkdband') || has('worked'))) return false;
  if (!only.length) return true;
  return only.some((o) => {
    switch (o) {
      case 'newdxcc': return has('newdxcc');
      case 'newgrid': return has('newgrid');
      case 'newband': return has('newdxcc') || has('newdxccband') || has('newgrid') || has('newgridband') || has('newcall') || has('wkd');
      case 'act': return has('act');
      case 'newref': return has('newref');
      default: return false;
    }
  });
}

/** Band activity history choices: by time (minutes) or by lines (decodes). */
export const BAND_KEEP: [string, string][] = [['t1', 'the last minute'], ['t2', 'the last 2 minutes'], ['t5', 'the last 5 minutes'], ['t15', 'the last 15 minutes'], ['t30', 'the last 30 minutes'],
  ['l100', 'the last 100 decodes'], ['l250', 'the last 250 decodes'], ['l500', 'the last 500 decodes'], ['l1000', 'the last 1000 decodes']];
export const DEFAULT_BAND_KEEP = 't5';
/** Which slot groups to drop (oldest first) to keep `keep` (see BAND_KEEP). Groups: their slot start (ms) and decode count, oldest first. */
export function bandTrim(groups: { slot: number; n: number }[], keep: string, now: number): number {
  const v = Number(keep.slice(1)) || 5;
  let drop = 0;
  if (keep.startsWith('l')) { let total = groups.reduce((a, g) => a + g.n, 0); while (drop < groups.length - 1 && total > v) total -= groups[drop++].n; }
  else { while (drop < groups.length - 1 && now - groups[drop].slot > v * 60_000) drop++; }
  return drop;
}
