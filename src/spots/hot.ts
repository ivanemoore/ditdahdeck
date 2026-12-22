// Spot list helpers (moved out of main.ts): band colours, and "what's hot": spots that just appeared and stations
// several people are spotting.
import { bandOf } from '../bands';
import type { Spot } from './spots';

export const BAND_COLORS: Record<string, string> = {
  160: '#c77dff', 80: '#a78bfa', 60: '#8ea2ff', 40: '#5aa9ff', 30: '#4cc9f0', 20: '#3ddc97', 17: '#a3d977',
  15: '#e9c46a', 12: '#f4a261', 10: '#ff8fab', 6: '#ff6b6b', 2: '#b388ff', '1.25': '#90be6d', '70c': '#48cae4',
};
export const bandColor = (hz: number) => BAND_COLORS[bandOf(hz)?.name ?? ''] ?? 'inherit';

const firstSeen = new Map<string, number>();
let primed = false;
const seenKey = (sp: Spot) => `${sp.call}|${bandOf(sp.freqHz)?.name ?? ''}`;
/** Call after each spot refresh. Spots already there on the first load don't count as new. */
export function noteFirstSeen(list: Spot[], now = Date.now()) {
  for (const sp of list) if (!firstSeen.has(seenKey(sp))) firstSeen.set(seenKey(sp), primed ? now : 0);
  primed = true;
  if (firstSeen.size > 5000) for (const [k, t] of firstSeen) if (now - t > 3 * 3600_000) firstSeen.delete(k);
}
/** First seen in the last 3 minutes. */
export const isFresh = (sp: Spot, now = Date.now()) => now - (firstSeen.get(seenKey(sp)) ?? 0) < 3 * 60_000;
/** Spotted by three or more in the last 10 minutes. */
export const isHot = (sp: Spot, now = Date.now()) => (sp.merged ?? 0) >= 3 && now - sp.time < 10 * 60_000;
