// Imported logbook history (from ADIF files). Kept apart from DitDahDeck's own log: it feeds worked-before,
// hunting and awards, but is never re-sent to PoLo or included in DitDahDeck's ADIF exports.
import { bandOf } from '../bands';
import type { Qso } from './qso';

import { idbGet as get, idbPut as put } from '../store';

const KEY = 'history.v1';
const savedListeners: (() => void)[] = [];
/** Called after the imported logs are saved (sync uses it). */
export function onHistorySaved(f: () => void) { savedListeners.push(f); }
async function store(h: History) { await put(KEY, h); for (const f of savedListeners) { try { f(); } catch { /* a listener failed */ } } }

export interface History { qsos: Qso[]; files: { name: string; count: number; at: string }[] }

export async function loadHistory(): Promise<History> {
  try { return (await get<History>(KEY)) ?? { qsos: [], files: [] }; } catch { return { qsos: [], files: [] }; }
}

/** Same contact? Same call, band and mode within 10 minutes. */
export const qsoKey = (q: Qso) => `${q.call}|${bandOf(q.freqHz)?.name ?? ''}|${q.mode}|${q.timeOn.slice(0, 15)}`;

/** Merge new records into history, skipping ones already there. Returns how many were added. */
export async function addToHistory(h: History, incoming: Qso[], fileName: string): Promise<number> {
  const seen = new Set(h.qsos.map(qsoKey));
  let added = 0;
  for (const q of incoming) {
    const k = qsoKey(q);
    if (seen.has(k)) continue;
    seen.add(k);
    // Drop empty fields to keep storage small.
    for (const f of Object.keys(q) as (keyof Qso)[]) if (q[f] === undefined || q[f] === '') delete q[f];
    h.qsos.push(q);
    added++;
  }
  h.files.push({ name: fileName, count: added, at: new Date().toISOString() });
  await store(h);
  return added;
}

export async function saveHistory(h: History) { await store(h); }

export async function clearHistory(h: History) {
  h.qsos = []; h.files = [];
  await store(h);
}
