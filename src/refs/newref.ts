import { canonRef, NORMALIZED_REFS } from '../programs';
const refOf = (sig: string, ref: string) => (NORMALIZED_REFS.has(sig) ? canonRef(sig, ref) : ref.trim().toUpperCase());
// New references for every program: a park, summit, island, lighthouse… you haven't worked yet.
// Worked = in your log for that program (the reference in "their reference"), plus, for POTA, your imported
// hunted-parks list. Used by the spot list (NEW PARK / NEW SUMMIT… tags and the "references I haven't worked"
// filter) and by FT8/FT4 Band activity (the program tag says NEW, and its "New references" filter).

/** Programs whose spots carry references worth collecting (DX, contests, satellites and the like don't). */
export const REF_PROGRAMS = new Set(['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HOTA', 'GMA', 'HEMA', 'Tiles', 'PARC', 'DTMBA', 'JCC', 'DFCF', 'IIA', 'USI', 'Towers', 'WLOTA', 'ARLHS', 'WCA', 'PPOTA']);

const NOUN: Record<string, string> = { POTA: 'PARK', SOTA: 'SUMMIT', WWFF: 'WWFF', WWBOTA: 'BUNKER', LLOTA: 'LIGHTHOUSE', HOTA: 'HUT', GMA: 'SUMMIT', HEMA: 'SUMMIT', Tiles: 'TILE', USI: 'ISLAND', IIA: 'ISLAND', Towers: 'TOWER', WLOTA: 'LIGHTHOUSE', ARLHS: 'LIGHTHOUSE', WCA: 'CASTLE', PPOTA: 'PUEBLO' };
/** "NEW PARK", "NEW SUMMIT", "NEW BUNKER"… for the program's tag. */
export const newRefLabel = (sig: string) => `NEW ${NOUN[sig] ?? sig.toUpperCase()}`;

export interface RefQso { theirSig?: string; theirRef?: string; theirActs?: { sig: string; ref: string }[]; freqHz?: number; mode?: string }

/** Reference formats that tell programs apart (programs not listed, like LLOTA, share POTA's and are left alone). */
const FORMATS: [string, RegExp][] = [
  ['PARC', /^[A-Z]{2}-[A-Z]{2,3}-\d{4}$/],
  ['WWFF', /^[A-Z0-9]{1,4}FF-\d{4}$/],
  ['HOTA', /^HOTA-\d+$/],
  ['SOTA', /^[A-Z0-9]{1,4}\/[A-Z]{2}-\d{3}$/],
  ['POTA', /^[A-Z0-9]{1,4}-\d{4,5}$/],
];
const OWN = new Map(FORMATS);
/**
 * Which program each logged reference belongs to. A QSO from a spot on several programs (PARC and POTA) was logged
 * with one program and every reference ("PARC US-MS-2539,US-2539"): a reference that doesn't fit that program's
 * format but fits another's (US-2539 is a POTA park) is that other program's. Programs with no format of their own
 * keep all their references.
 */
export function theirActs(q: RefQso): { sig: string; ref: string }[] {
  if (q.theirActs?.length) return q.theirActs.map((a) => ({ sig: a.sig, ref: refOf(a.sig, a.ref) }));
  if (!q.theirRef) return [];
  const sig = q.theirSig || 'POTA';
  return q.theirRef.split(',').map((r) => refOf(sig, r)).filter(Boolean).map((ref) => {
    const own = OWN.get(sig);
    if (!own || own.test(ref) && !(sig === 'POTA' && FORMATS.slice(0, 3).some(([, re]) => re.test(ref)))) return { sig, ref };
    const other = FORMATS.find(([, re]) => re.test(ref));
    return { sig: other ? other[0] : sig, ref };
  });
}
/**
 * The programs and references of a spot, each reference with its own program (for the log). A reference with no program
 * of its own on a merged spot (POTA + PARC) goes by its format: US-GA-7467 is PARC even on a POTA line.
 */
export const spotActs = (sp: { sig: string; refs: { id: string; sig?: string }[] }) => sp.refs.map((r) => ({
  sig: r.sig ?? theirActs({ theirSig: sp.sig, theirRef: r.id })[0]?.sig ?? sp.sig, ref: r.id.toUpperCase() }));

/** References in the log, per program. POTA also takes logged references with no program set (older logs). */
export function workedRefs(qsos: RefQso[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const q of qsos) {
    for (const a of theirActs(q)) {
      let set = out.get(a.sig);
      if (!set) out.set(a.sig, (set = new Set()));
      set.add(a.ref);
    }
  }
  return out;
}

export interface NewRefCtx {
  worked: Map<string, Set<string>>;
  /** POTA parks known as hunted (imported list plus the log). */
  huntedParks?: Set<string>;
  /** Whether there's any log at all: with an empty log nothing is called new (we don't know your history). */
  haveLog: boolean;
}

const POTA_REF = /^[A-Z0-9]{1,4}-\d{4,5}$/;
export function isNewRef(ref: string, sig: string, c: NewRefCtx): boolean {
  if (!REF_PROGRAMS.has(sig) || !ref) return false;
  const id = refOf(sig, ref);
  if (sig === 'POTA') {
    if (!POTA_REF.test(id)) return false;
    const h = c.huntedParks;
    if (h && h.size) return !h.has(id) && !c.worked.get('POTA')?.has(id);
    if (!c.haveLog) return false;
    return !c.worked.get('POTA')?.has(id);
  }
  if (!c.haveLog) return false;
  return !c.worked.get(sig)?.has(id);
}

/** The new references among a spot's (or an activator's) references, with their program. */
export function newRefsOf(refs: { id: string; sig?: string }[], sig: string, c: NewRefCtx): { id: string; sig: string }[] {
  return refs.map((r) => ({ id: r.id, sig: r.sig ?? sig })).filter((r) => isNewRef(r.id, r.sig, c));
}

/** CW, phone or digital: how award programs (POTA's band-mode awards) group modes. */
export function modeGroup(mode: string): 'CW' | 'PH' | 'DG' {
  const u = (mode || '').toUpperCase();
  return u === 'CW' ? 'CW' : ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV'].includes(u) ? 'PH' : 'DG';
}
const GROUP_NAME = { CW: 'CW', PH: 'phone', DG: 'digital' } as const;
/** References worked per program on each band and mode group: "US-4432|20|CW". */
export function workedRefsBandMode(qsos: RefQso[], bandOfHz: (hz: number) => string | null): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const q of qsos) {
    const band = q.freqHz ? bandOfHz(q.freqHz) : null;
    if (!band || !q.mode) continue;
    const g = modeGroup(q.mode);
    for (const a of theirActs(q)) {
      let set = out.get(a.sig);
      if (!set) out.set(a.sig, (set = new Set()));
      set.add(`${a.ref}|${band}|${g}`);
    }
  }
  return out;
}
/**
 * References already in your log, but not on this band and mode group: new for POTA's band-mode awards (and other
 * programs that count a reference per band and mode). New references altogether are left out (they're NEW PARK…).
 */
export function newOnBandMode(refs: { id: string; sig?: string }[], sig: string, band: string | null, mode: string, c: NewRefCtx & { workedBM?: Map<string, Set<string>> }): { id: string; sig: string }[] {
  if (!band || !c.workedBM || !c.haveLog) return [];
  const g = modeGroup(mode);
  return refs.map((r) => ({ id: r.id.trim().toUpperCase(), sig: r.sig ?? sig }))
    .filter((r) => REF_PROGRAMS.has(r.sig) && c.worked.get(r.sig)?.has(r.id) && !c.workedBM!.get(r.sig)?.has(`${r.id}|${band}|${g}`));
}
export const bandModeLabel = (band: string, mode: string) => `NEW ${band}m ${GROUP_NAME[modeGroup(mode)]}`;
