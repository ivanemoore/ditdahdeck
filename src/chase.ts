// The "to chase" list: references you want (marked ☆ from the spot list, usually a NEW one), alerted whenever they're
// spotted, and taken off once they're in your log.
import { theirActs, type RefQso } from './refs/newref';

export interface ChaseRef { sig: string; ref: string; name?: string; added: number }

export const chaseKey = (sig: string, ref: string) => `${sig}|${ref.trim().toUpperCase()}`;
export const isChased = (list: ChaseRef[] | undefined, sig: string, ref: string) => !!list?.some((c) => chaseKey(c.sig, c.ref) === chaseKey(sig, ref));

/** Add or take off (toggle). */
export function toggleChase(list: ChaseRef[] | undefined, c: Omit<ChaseRef, 'added'>, now = Date.now()): ChaseRef[] {
  const l = list ?? [];
  return isChased(l, c.sig, c.ref) ? l.filter((x) => chaseKey(x.sig, x.ref) !== chaseKey(c.sig, c.ref)) : [...l, { ...c, ref: c.ref.trim().toUpperCase(), added: now }];
}

/** Take off the ones now in the log (a QSO after they were added). Returns the list left and those worked. */
export function pruneWorked(list: ChaseRef[] | undefined, qsos: (RefQso & { timeOn: string })[]): { left: ChaseRef[]; worked: ChaseRef[] } {
  const l = list ?? [];
  if (!l.length) return { left: l, worked: [] };
  const got = new Set<string>();
  for (const q of qsos) for (const a of theirActs(q)) got.add(chaseKey(a.sig, a.ref));
  const worked = l.filter((c) => got.has(chaseKey(c.sig, c.ref)));
  return { left: l.filter((c) => !worked.includes(c)), worked };
}

/** The chased reference a spot carries, if any. */
export const chasedOn = (list: ChaseRef[] | undefined, sp: { sig: string; refs: { id: string; sig?: string }[] }) =>
  list?.length ? sp.refs.find((r) => isChased(list, r.sig ?? sp.sig, r.id)) : undefined;
