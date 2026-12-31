// Frequency memories: named frequencies (with a mode) recalled with one click from the ★ menu beside the frequency.
// Kept in the settings, so they sync between devices with them.
import { bandOf } from './bands';

export interface FreqMemory { id: string; name: string; hz: number; mode?: string }

export const memId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The memories grouped by band (in band order, then by frequency); out-of-band ones last under "Other". */
export function memoriesByBand(list: FreqMemory[]): { band: string; items: FreqMemory[] }[] {
  const groups = new Map<string, FreqMemory[]>();
  for (const m of [...list].sort((a, b) => a.hz - b.hz)) {
    const b = bandOf(m.hz);
    const k = b ? `${b.name} m` : 'Other';
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return [...groups.entries()].sort(([a, x], [b, y]) => (a === 'Other' ? 1 : b === 'Other' ? -1 : x[0].hz - y[0].hz)).map(([band, items]) => ({ band, items }));
}

/** A suggested name for the frequency you're on: "14.062 CW". */
export const suggestMemName = (hz: number, mode?: string) => `${(hz / 1e6).toFixed(3)}${mode ? ` ${mode}` : ''}`;

/** Add one (a memory on the same frequency and mode is replaced, so saving twice doesn't make two). */
export function addMemory(list: FreqMemory[], m: Omit<FreqMemory, 'id'>): FreqMemory[] {
  const same = list.find((x) => Math.abs(x.hz - m.hz) < 50 && (x.mode ?? '') === (m.mode ?? ''));
  if (same) return list.map((x) => (x === same ? { ...x, name: m.name } : x));
  return [...list, { ...m, id: memId() }];
}
