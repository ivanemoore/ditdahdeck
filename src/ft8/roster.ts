// Call roster: one line per station heard (like GridTracker's), instead of a scrolling stream of decodes.
// Each station keeps its latest message, grid, signal and when it was last heard, and drops off after a while.
import type { Ft8Decode } from './engine';
import type { Parsed } from './messages';

export interface RosterEntry {
  call: string;
  grid?: string;
  snr: number;
  freq: number;
  /** When it was first and last heard (ms). */
  first: number;
  last: number;
  /** Its latest message and the slot it was in (for calling it from the roster). */
  d: Ft8Decode & { slot: number };
  p: Parsed;
  /** How many times it was heard. */
  n: number;
}

export type RosterSort = 'last' | 'call' | 'snr' | 'grid' | 'dxcc';

export class Roster {
  private map = new Map<string, RosterEntry>();

  /** Add one slot's decodes (not our own). */
  add(slot: number, list: { d: Ft8Decode; p: Parsed }[], myCall: string, now = Date.now()) {
    for (const { d, p } of list) {
      const call = p.from;
      if (!call || call === myCall || call.startsWith('<')) continue;
      const grid = p.grid && /^[A-R]{2}\d{2}$/i.test(p.grid) && p.grid.toUpperCase() !== 'RR73' ? p.grid.toUpperCase() : undefined;
      const old = this.map.get(call);
      this.map.set(call, {
        call, grid: grid ?? old?.grid, snr: d.snr, freq: d.freq, first: old?.first ?? now, last: now,
        d: { ...d, slot }, p, n: (old?.n ?? 0) + 1,
      });
    }
  }

  /** Drop stations not heard for `expireMs`. */
  prune(expireMs: number, now = Date.now()) {
    for (const [k, e] of this.map) if (now - e.last > expireMs) this.map.delete(k);
  }

  clear() { this.map.clear(); }
  get size() { return this.map.size; }

  rows(sort: RosterSort = 'last', dir: 1 | -1 = 1, dxccName: (call: string) => string = () => ''): RosterEntry[] {
    const cmp: Record<RosterSort, (a: RosterEntry, b: RosterEntry) => number> = {
      last: (a, b) => b.last - a.last || a.call.localeCompare(b.call),
      call: (a, b) => a.call.localeCompare(b.call),
      snr: (a, b) => b.snr - a.snr,
      grid: (a, b) => (a.grid ?? '~').localeCompare(b.grid ?? '~'),
      dxcc: (a, b) => dxccName(a.call).localeCompare(dxccName(b.call)) || a.call.localeCompare(b.call),
    };
    return [...this.map.values()].sort((a, b) => cmp[sort](a, b) * dir);
  }
}

/** "12 s", "3 m" since a time. */
export function ageText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} m`;
}
