// New references for every program: a park, summit, island, lighthouse… you haven't worked yet.
// Worked = in your log for that program (the reference in "their reference"), plus, for POTA, your imported
// hunted-parks list. Used by the spot list (NEW PARK / NEW SUMMIT… tags and the "references I haven't worked"
// filter) and by FT8/FT4 Band activity (the program tag says NEW, and its "New references" filter).

/** Programs whose spots carry references worth collecting (DX, contests, satellites and the like don't). */
export const REF_PROGRAMS = new Set(['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HOTA', 'GMA', 'HEMA', 'Tiles', 'PARC', 'DTMBA', 'JCC', 'DFCF', 'IIA']);

const NOUN: Record<string, string> = { POTA: 'PARK', SOTA: 'SUMMIT', WWFF: 'WWFF', WWBOTA: 'BUNKER', LLOTA: 'LIGHTHOUSE', HOTA: 'HUT', GMA: 'SUMMIT', HEMA: 'SUMMIT', Tiles: 'TILE' };
/** "NEW PARK", "NEW SUMMIT", "NEW BUNKER"… for the program's tag. */
export const newRefLabel = (sig: string) => `NEW ${NOUN[sig] ?? sig.toUpperCase()}`;

export interface RefQso { theirSig?: string; theirRef?: string }

/** References in the log, per program. POTA also takes logged references with no program set (older logs). */
export function workedRefs(qsos: RefQso[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const q of qsos) {
    if (!q.theirRef) continue;
    const sig = q.theirSig || 'POTA';
    let set = out.get(sig);
    if (!set) out.set(sig, (set = new Set()));
    for (const r of q.theirRef.split(',')) { const id = r.trim().toUpperCase(); if (id) set.add(id); }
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
  const id = ref.trim().toUpperCase();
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
