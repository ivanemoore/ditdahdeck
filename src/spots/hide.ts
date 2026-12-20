// "Hide ▾" spot filters: worked stations, worked references, worked grids, DX only, event stations only.
import type { Spot } from './spots';

export type WorkedScope = 'bandToday' | 'today' | 'band' | 'ever';
export interface HideOpts {
  worked: boolean;
  workedScope: WorkedScope;
  refs: boolean;
  grids: boolean;
  dxOnly: boolean;
  eventsOnly: boolean;
  watchOnly: boolean;
}
export const defaultHide = (): HideOpts => ({ worked: false, workedScope: 'bandToday', refs: false, grids: false, dxOnly: false, eventsOnly: false, watchOnly: false });
export const hideCount = (h: HideOpts) => [h.worked, h.refs, h.grids, h.dxOnly, h.eventsOnly, h.watchOnly].filter(Boolean).length;

export interface HideCtx {
  /** Worked this (base) call? band is e.g. '20' or null when unknown. */
  workedCall(call: string, band: string | null, scope: WorkedScope): boolean;
  workedRef(ref: string, sig: string): boolean;
  workedGrid(grid4: string): boolean;
  /** Grid of the spot, if known (from its location). */
  gridOf(sp: Spot): string | null;
  isDx(call: string): boolean | null;   // null = unknown (country data not loaded)
  isEvent(call: string): boolean;
  isWatched(sp: Spot): boolean;
  bandOf(hz: number): string | null;
}

export function applyHide(list: Spot[], h: HideOpts, c: HideCtx): Spot[] {
  if (!hideCount(h)) return list;
  return list.filter((sp) => {
    // "Only show" options combine as OR: event stations or watch-list matches (DX only narrows further).
    if ((h.eventsOnly || h.watchOnly) && !((h.eventsOnly && c.isEvent(sp.call)) || (h.watchOnly && c.isWatched(sp)))) return false;
    if (h.worked && c.workedCall(sp.call, c.bandOf(sp.freqHz), h.workedScope)) return false;
    if (h.refs && sp.refs.length && sp.refs.every((r) => c.workedRef(r.id, r.sig ?? sp.sig))) return false;
    if (h.grids) { const g = c.gridOf(sp); if (g && c.workedGrid(g.slice(0, 4).toUpperCase())) return false; }
    if (h.dxOnly && c.isDx(sp.call) === false) return false;
    return true;
  });
}
