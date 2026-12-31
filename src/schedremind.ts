// A reminder for a scheduled activation (Activate → Schedules, and an Active trip's activations): 10 minutes before it
// starts, or when DitDahDeck is opened during it. Once per schedule. It only reminds: starting it is a button press,
// and nothing is spotted or sent.
import type { SavedPlan } from './plan';

export const REMIND_BEFORE_MS = 10 * 60_000;
const KEY = 'ditdahdeck.schedTold.v1';

/** The references of a schedule (its own and any it's activated together with). */
export const planRefs = (p: Pick<SavedPlan, 'sig' | 'ref' | 'also'>) => [{ sig: p.sig, ref: p.ref }, ...(p.also ?? [])].filter((r) => r.sig && r.ref);
/** Each schedule is reminded once (its id and start, so moving it to another time reminds again). */
export const toldKey = (p: Pick<SavedPlan, 'id' | 'start'>) => `${p.id}|${p.start}`;

/**
 * The schedule to remind about now, if any: one with references that starts within 10 minutes or is under way (until
 * its planned end, at most an hour in), not reminded yet, and not already being activated.
 */
export function dueSchedule(entries: SavedPlan[], now: number, told: Set<string>, activating: { sig: string; ref: string }[]): { plan: SavedPlan; startsIn: number } | null {
  const on = new Set(activating.map((a) => `${a.sig}|${a.ref.toUpperCase()}`));
  const due = entries.filter((p) => {
    const s = Date.parse(p.start);
    if (!Number.isFinite(s) || !planRefs(p).length || told.has(toldKey(p))) return false;
    if (now < s - REMIND_BEFORE_MS || now >= s + Math.min(p.minutes || 60, 60) * 60_000) return false;
    return !planRefs(p).some((r) => on.has(`${r.sig}|${r.ref.toUpperCase()}`));
  }).sort((a, b) => a.start.localeCompare(b.start));
  return due[0] ? { plan: due[0], startsIn: Date.parse(due[0].start) - now } : null;
}

/** What the reminder says. */
export function remindText(p: SavedPlan, startsIn: number, hhmm: (d: Date) => string): string {
  const what = `${planRefs(p).map((r) => `${r.sig} ${r.ref}`).join(' + ')}${p.name ? ` (${p.name})` : ''}`;
  const at = hhmm(new Date(p.start));
  if (startsIn > 60_000) return `Your ${what} activation starts at ${at}, in ${Math.round(startsIn / 60_000)} minutes.`;
  if (startsIn > -60_000) return `Your ${what} activation starts now (${at}).`;
  return `Your ${what} activation was planned to start at ${at}.`;
}

export function loadTold(ls: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Set<string> {
  try { const v = JSON.parse(ls?.getItem(KEY) ?? '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); }
}
export function saveTold(told: Set<string>, ls: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try { ls?.setItem(KEY, JSON.stringify([...told].slice(-100))); } catch { /* full */ }
}
