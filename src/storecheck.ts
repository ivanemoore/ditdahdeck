// Save-file check: what's stored on the device is checked at start-up. Broken records are repaired where possible
// (a missing id, a frequency saved as text), and anything unreadable is copied aside before it could be
// overwritten, so nothing is lost silently.
import type { Qso } from './log/qso';
import { canonSig } from './programs';

export interface CheckReport { repaired: number; dropped: number; notes: string[] }

const isStr = (v: unknown): v is string => typeof v === 'string';
const mkId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Check and repair a list of QSOs. Records with no call or no usable time are set aside, not deleted. */
export function checkQsos(raw: unknown): { qsos: Qso[]; bad: unknown[]; repaired: number } {
  if (!Array.isArray(raw)) return { qsos: [], bad: raw == null ? [] : [raw], repaired: 0 };
  const out: Qso[] = [], bad: unknown[] = [];
  const ids = new Set<string>();
  let repaired = 0;
  for (const r of raw) {
    if (!r || typeof r !== 'object') { bad.push(r); continue; }
    const q = { ...(r as Record<string, unknown>) } as Record<string, unknown>;
    let fixed = false;
    if (!isStr(q.call) || !q.call.trim()) { bad.push(r); continue; }
    if (!isStr(q.timeOn) || Number.isNaN(Date.parse(q.timeOn))) { bad.push(r); continue; }
    if (!isStr(q.id) || !q.id || ids.has(q.id)) { q.id = mkId(); fixed = true; }
    if (typeof q.freqHz !== 'number' || !Number.isFinite(q.freqHz)) {
      const n = Number(q.freqHz);
      q.freqHz = Number.isFinite(n) ? n : 0; fixed = true;
    }
    for (const k of ['mode', 'rstSent', 'rstRcvd', 'myCall'] as const) if (!isStr(q[k])) { q[k] = q[k] == null ? '' : String(q[k]); fixed = true; }
    // Program names saved in another case ("TILES" from Put in an activation, before Dec 2026): the usual spelling.
    const refOf = { mySig: q.myRef, theirSig: q.theirRef } as Record<string, unknown>;
    for (const k of ['mySig', 'theirSig'] as const) if (isStr(q[k])) { const c = canonSig(q[k], isStr(refOf[k]) ? refOf[k] as string : undefined); if (c !== q[k]) q[k] = c; }
    for (const k of ['myActs', 'theirActs'] as const) if (Array.isArray(q[k])) q[k] = (q[k] as { sig: string; ref?: string }[]).map((a) => (a && isStr(a.sig) ? { ...a, sig: canonSig(a.sig, isStr(a.ref) ? a.ref : undefined) } : a));
    ids.add(q.id as string);
    if (fixed) repaired++;
    out.push(q as unknown as Qso);
  }
  return { qsos: out, bad, repaired };
}

/** Copy something unreadable aside (a dated localStorage key) so it can be recovered by hand. */
export function setAside(key: string, raw: string) {
  try { localStorage.setItem(`${key}.unreadable-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`, raw); } catch { /* full */ }
}

/** Keys set aside earlier (for the diagnostics report and Settings → Advanced). */
export function setAsideKeys(): string[] {
  const out: string[] = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.includes('.unreadable-')) out.push(k); } } catch { /* unavailable */ }
  return out.sort();
}
