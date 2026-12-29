// Putting QSOs into an activation after the fact: for contacts made before the activation was set up (or logged
// under the wrong one). The activation is the QSO's MY_ fields: mySig/myRef (the first program and every reference)
// and myActs (each program and reference, for n-fers).
import type { Qso } from './qso';
import { canonRef, canonSig } from '../programs';

export interface Act { sig: string; ref: string }

/** The activation a QSO belongs to, as a list (empty if none). */
export const actsOf = (q: Qso): Act[] => (q.myActs?.length ? q.myActs : q.mySig && q.myRef ? q.myRef.split(/,\s*/).map((ref) => ({ sig: q.mySig!, ref: ref.trim() })) : []).map((a) => ({ ...a, sig: canonSig(a.sig) }));
/** "POTA US-4432, US-4433 + SOTA W7A/MN-001". */
export function actsLabel(acts: Act[]): string {
  const by = new Map<string, string[]>();
  for (const a of acts) by.set(a.sig, [...(by.get(a.sig) ?? []), a.ref]);
  return [...by].map(([s, r]) => `${s} ${r.join(', ')}`).join(' + ');
}
const keyOf = (acts: Act[]) => acts.map((a) => `${a.sig}:${a.ref.toUpperCase()}`).sort().join('|');

export interface PastActivation { acts: Act[]; day: string; count: number; label: string }

/** The activations in the log, newest first: one per set of references and UTC day. */
export function pastActivations(qsos: Qso[], limit = 30): PastActivation[] {
  const m = new Map<string, PastActivation>();
  for (const q of qsos) {
    const acts = actsOf(q);
    if (!acts.length) continue;
    const day = q.timeOn.slice(0, 10);
    const k = `${day}|${keyOf(acts)}`;
    const e = m.get(k);
    if (e) e.count++; else m.set(k, { acts: acts.map((a) => ({ ...a })), day, count: 1, label: actsLabel(acts) });
  }
  return [...m.values()].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.count - a.count)).slice(0, limit);
}

/** Clean up references typed by hand: upper case, no blanks, no duplicates. */
export function cleanActs(acts: Act[]): Act[] {
  const out: Act[] = [];
  for (const a of acts) {
    const sig = canonSig(a.sig), ref = canonRef(sig, a.ref); // "Tiles", not "TILES": the uploads match on it
    if (!sig || !ref || out.some((x) => x.sig === sig && x.ref === ref)) continue;
    out.push({ sig, ref });
  }
  return out;
}

/** The selected QSOs that already belong to a different activation. */
export const inOtherActivation = (qsos: Qso[], acts: Act[]) => qsos.filter((q) => actsOf(q).length && keyOf(actsOf(q)) !== keyOf(acts));

/** Put the QSOs in the activation (or take them out of any, with an empty list). Returns how many changed. */
export function assignActivation(qsos: Qso[], acts: Act[]): number {
  let n = 0;
  for (const q of qsos) {
    const before = keyOf(actsOf(q));
    if (acts.length) {
      q.mySig = acts[0].sig;
      q.myRef = acts.map((a) => a.ref).join(', '); // as the log bar writes it (activationLabel)
      q.myActs = acts.map((a) => ({ ...a }));
    } else { delete q.mySig; delete q.myRef; delete q.myActs; }
    if (keyOf(actsOf(q)) !== before) n++;
  }
  return n;
}
