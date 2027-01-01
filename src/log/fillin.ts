// Filling in what a QSO is missing after the fact (Jan 2027): logged offline, the callbook look-up couldn't run, so
// name, QTH, state and grid stayed empty. Once back online DitDahDeck looks those calls up again and fills only the
// empty fields (never what the operator typed). And changing "my grid" on QSOs logged before the location was set.
// No DOM here.
import { normGrid as caseGrid } from '../spots/refs';
import type { Qso } from './qso';

/** A Maidenhead locator in its usual case (DM43cf), or '' when it isn't one. */
export function normGrid(g: string): string {
  const t = g.trim();
  return /^[A-R]{2}[0-9]{2}([A-X]{2}([0-9]{2})?)?$/i.test(t) ? caseGrid(t) : '';
}
/** What a look-up can give a QSO. */
export interface FillInfo { name?: string; qth?: string; state?: string; county?: string; country?: string; grid?: string; lat?: number; lon?: number; dxcc?: number }
/** A look-up's answer: details, "the callbook doesn't know this call", or "couldn't ask" (offline, signed out…). */
export type FillAnswer = FillInfo | 'notfound' | 'failed';

/** Something a callbook could add: no name, no place (QTH, state or country) or no grid. */
export function missingDetails(q: Qso): boolean {
  return !q.name || (!q.qth && !q.state && !q.country) || !q.grid;
}

/** DitDahDeck-logged QSOs from the last `days` days still waiting for a look-up (none has answered for them yet). */
export function autoFillCandidates(list: Qso[], now = Date.now(), days = 14): Qso[] {
  const since = now - days * 86_400_000;
  return list.filter((q) => !q.lookedUp && missingDetails(q) && Date.parse(q.timeOn) >= since);
}

/** The QSO with its empty fields filled from `info` (a new object: the undo snapshots keep the old one), and which fields. */
export function fillFrom(q: Qso, info: FillInfo, when = new Date().toISOString()): { qso: Qso; filled: string[] } {
  const out: Qso = { ...q, lookedUp: when };
  const filled: string[] = [];
  for (const k of ['name', 'qth', 'state', 'county', 'country'] as const) {
    const v = info[k]?.trim();
    if (v && !out[k]) { out[k] = v; filled.push(k); }
  }
  if (info.dxcc && !out.dxcc) { out.dxcc = info.dxcc; filled.push('dxcc'); }
  const g = info.grid ? normGrid(info.grid) : '';
  if (g && !out.grid) {
    out.grid = g; filled.push('grid');
    // The callbook's position goes with its grid; the distance is worked out again from it.
    if (typeof info.lat === 'number' && typeof info.lon === 'number' && out.lat === undefined) { out.lat = info.lat; out.lon = info.lon; }
    delete out.distKm;
  }
  return { qso: out, filled };
}

export interface FillResult { checked: number; filled: number; notFound: number; failed: number; stopped: boolean }

/**
 * Look each QSO's call up (one at a time, `gapMs` apart, so a callbook isn't hammered) and fill its empty fields.
 * `put` receives each changed QSO. Three "couldn't ask" answers in a row stop it: still offline.
 */
export async function fillMissing(list: Qso[], look: (call: string) => Promise<FillAnswer>, put: (q: Qso) => void,
  opts: { gapMs?: number; onStep?: (done: number, total: number) => void; cancelled?: () => boolean } = {}): Promise<FillResult> {
  const r: FillResult = { checked: 0, filled: 0, notFound: 0, failed: 0, stopped: false };
  const cache = new Map<string, FillAnswer>();
  let failedRun = 0;
  for (const q of list) {
    if (opts.cancelled?.()) { r.stopped = true; break; }
    const call = q.call.toUpperCase();
    let a = cache.get(call);
    if (!a) {
      if (r.checked && opts.gapMs) await new Promise((res) => setTimeout(res, opts.gapMs));
      try { a = await look(call); } catch { a = 'failed'; }
      if (a !== 'failed') cache.set(call, a);
    }
    r.checked++;
    if (a === 'failed') { r.failed++; if (++failedRun >= 3) { r.stopped = true; break; } opts.onStep?.(r.checked, list.length); continue; }
    failedRun = 0;
    if (a === 'notfound') { r.notFound++; put({ ...q, lookedUp: new Date().toISOString() }); }
    else { const f = fillFrom(q, a); put(f.qso); if (f.filled.length) r.filled++; }
    opts.onStep?.(r.checked, list.length);
  }
  return r;
}

/** The QSO with my grid changed (a new object); the distance is worked out again. Null if the grid isn't valid. */
export function withMyGrid(q: Qso, grid: string): Qso | null {
  const g = normGrid(grid);
  if (!g) return null;
  const out: Qso = { ...q, myGrid: g };
  delete out.distKm;
  return out;
}

/**
 * After I change my grid: the QSOs that were probably logged at the new place under the old grid, i.e. those since
 * `sinceMs` (the start of today's activity) whose grid is the old one or unset.
 */
export function qsosUnderOldGrid(list: Qso[], oldGrid: string, sinceMs: number): Qso[] {
  const o = normGrid(oldGrid);
  return list.filter((q) => Date.parse(q.timeOn) >= sinceMs && (!q.myGrid || (o && normGrid(q.myGrid) === o)));
}
