// Reference lookups (park / summit / site names) via Spothole, cached on the device so they also
// show offline once looked up.
import { httpGetJson } from '../platform';
import { distanceMiles, latLonToGrid } from '../geo';
import { canonRef, NORMALIZED_REFS } from '../programs';

export interface RefInfo { status: 'found' | 'unknown' | 'invalid' | 'offline'; name?: string; grid?: string; lat?: number; lon?: number; message?: string }

const KEY = 'ditdahdeck.refcache.v1';
let cache: Record<string, RefInfo> = {};
try { cache = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* no storage */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* ignore */ } };
const k = (sig: string, ref: string) => `${sig}|${ref.toUpperCase()}`;

export const cachedRef = (sig: string, ref: string): RefInfo | undefined => cache[k(sig, ref)];

const cleanName = (n: unknown) => String(n ?? '').trim().replace(/^"(.*)"$/, '$1');
export const normGrid = (g: string) => g.slice(0, 4).toUpperCase() + g.slice(4).toLowerCase();

export async function lookupRef(sig: string, ref: string): Promise<RefInfo> {
  if (sig === 'Tiles') { // Tiles references are 6-character grid squares; no site list to look up
    const g = ref.trim();
    return /^[A-R]{2}[0-9]{2}[A-X]{2}$/i.test(g) ? { status: 'found', name: `Grid square ${normGrid(g)}`, grid: normGrid(g) }
      : { status: 'invalid', message: 'Tiles uses a 6-character grid, e.g. DM43gl' };
  }
  // Beaches On The Air has no reference list: the beach's name is the reference (the site gives a code instead).
  if (sig === 'BOTA') return { status: 'found', name: ref.trim() || 'Your beach' };
  const id = NORMALIZED_REFS.has(sig) ? canonRef(sig, ref) : ref.trim().toUpperCase();
  const hit = cache[k(sig, id)];
  if (hit && hit.status === 'found') return hit;
  let info: RefInfo;
  try {
    const d = await httpGetJson(`https://spothole.app/api/v3/lookup/activityref?activity=${encodeURIComponent(sig)}&id=${encodeURIComponent(id)}`) as Record<string, unknown>;
    info = d && d.name
      ? { status: 'found', name: cleanName(d.name), grid: d.grid ? String(d.grid) : undefined,
        lat: typeof d.latitude === 'number' ? d.latitude : undefined, lon: typeof d.longitude === 'number' ? d.longitude : undefined }
      : { status: 'unknown', message: `Not found in ${sig}'s list` };
  } catch (e) {
    const msg = (e as Error).message;
    info = /HTTP 422/.test(msg) ? { status: 'invalid', message: `Doesn't look like a ${sig} reference` }
      : { status: 'offline', message: "Can't check right now (offline?)" };
  }
  if (info.status !== 'offline') { cache[k(sig, id)] = info; persist(); }
  return info;
}

/** Suggestions while typing (prefix match on reference IDs). */
export async function searchRefs(sig: string, prefix: string): Promise<{ id: string; name: string }[]> {
  try {
    const d = await httpGetJson(`https://spothole.app/api/v3/lookup/activityref/search?activity=${encodeURIComponent(sig)}&prefix=${encodeURIComponent(prefix.toUpperCase())}&limit=8`);
    return Array.isArray(d) ? (d as Record<string, unknown>[]).filter((r) => r.id).map((r) => ({ id: String(r.id), name: String(r.name ?? '') })) : [];
  } catch { return []; }
}

// ---------- "What can I activate here?" ----------

export interface NearbyRef { sig: string; ref: string; name: string; distM: number; likely: boolean; note: string; lat?: number; lon?: number }

/**
 * How close you need to be for each program, judged from the single point Spothole knows per reference.
 * Parks are areas, so their point is only the park's representative location: "likely" is a hint, not proof.
 */
const RULES: Record<string, { likelyM: number; note: string }> = {
  POTA: { likelyM: 2000, note: 'Park: check you are inside the boundary' },
  WWFF: { likelyM: 2000, note: 'Park: check you are inside the boundary' },
  SOTA: { likelyM: 200, note: 'Must be in the activation zone (near the summit)' },
  GMA: { likelyM: 200, note: 'Must be at the summit' },
  HOTA: { likelyM: 500, note: 'Within 500 m of the site' },
  WWBOTA: { likelyM: 1000, note: 'Within the bunker zone (usually 1 km)' },
  LLOTA: { likelyM: 200, note: 'Within 200 m of the lake shore' },
  HEMA: { likelyM: 200, note: 'Must be at the summit' },
  Towers: { likelyM: 200, note: 'From the tower or within 200 m of it' },
  WLOTA: { likelyM: 300, note: 'At or close to the lighthouse' },
  ARLHS: { likelyM: 300, note: 'At or close to the light' },
  WCA: { likelyM: 500, note: 'At the castle or fort' },
  PPOTA: { likelyM: 2000, note: 'In the town or place' },
};
const USI_KIND: Record<string, string> = { S: 'Shore island', L: 'Lake island', R: 'River island' };

// ---- Offline copy of the references around a place (for activations without signal) ----
const OKEY = 'ditdahdeck.refsOffline.v1';
interface OfflineRef { sig: string; ref: string; name: string; lat: number; lon: number }
interface OfflineSet { lat: number; lon: number; at: string; refs: OfflineRef[] }
const readOffline = (): OfflineSet[] => { try { return JSON.parse(localStorage.getItem(OKEY) ?? '[]'); } catch { return []; } };
export const offlineRefSets = () => readOffline().map((s) => ({ lat: s.lat, lon: s.lon, at: s.at, count: s.refs.length }));

/** Download every reference within ~0.5° (≈ 50 km) of a point and keep it on the device. */
export async function saveRefsForOffline(lat: number, lon: number, programs: string[]): Promise<number> {
  const d = 0.5;
  const acts = programs.filter((p) => p !== 'Tiles');
  const data = await httpGetJson(`https://spothole.app/api/v3/refs?bbox=${(lon - d).toFixed(4)},${(lat - d).toFixed(4)},${(lon + d).toFixed(4)},${(lat + d).toFixed(4)}&activity=${encodeURIComponent(acts.join(','))}`);
  const refs: OfflineRef[] = [];
  if (Array.isArray(data)) {
    for (const r of data as Record<string, unknown>[]) {
      if (typeof r.latitude !== 'number' || typeof r.longitude !== 'number' || !r.id) continue;
      refs.push({ sig: String(r.activity ?? ''), ref: String(r.id), name: cleanName(r.name) ?? '', lat: r.latitude, lon: r.longitude });
      cache[k(String(r.activity ?? ''), String(r.id))] = { status: 'found', name: cleanName(r.name), lat: r.latitude, lon: r.longitude };
    }
  }
  persist();
  // Keep up to 5 areas; replace one that's close to this one.
  const sets = readOffline().filter((s) => distanceMiles([s.lat, s.lon], [lat, lon]) > 20).slice(-4);
  sets.push({ lat, lon, at: new Date().toISOString(), refs });
  try { localStorage.setItem(OKEY, JSON.stringify(sets)); } catch { throw new Error('Not enough storage on this device for that many references'); }
  return refs.length;
}

function offlineNear(lat: number, lon: number, acts: string[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const s of readOffline()) {
    if (distanceMiles([s.lat, s.lon], [lat, lon]) > 30) continue;
    for (const r of s.refs) if (acts.includes(r.sig)) out.push({ activity: r.sig, id: r.ref, name: r.name, latitude: r.lat, longitude: r.lon });
  }
  return out;
}

export async function nearbyRefs(lat: number, lon: number, programs: string[]): Promise<NearbyRef[]> {
  const d = 0.1; // ≈ 11 km box; Spothole allows up to 2°
  // US Islands: Spothole has no positions for them; they come from USI's own island map (refs/usiislands.ts).
  const usiP = programs.includes('USI') ? import('../refs/usiislands').then((m) => m.usiIslands()).catch(() => []) : Promise.resolve([]);
  const acts = programs.filter((p) => p !== 'Tiles' && p !== 'USI');
  let data: unknown;
  const usi = await usiP;
  try {
    if (!acts.length) throw new Error('none');
    data = await httpGetJson(`https://spothole.app/api/v3/refs?bbox=${(lon - d).toFixed(4)},${(lat - d).toFixed(4)},${(lon + d).toFixed(4)},${(lat + d).toFixed(4)}&activity=${encodeURIComponent(acts.join(','))}`);
  } catch (e) {
    data = offlineNear(lat, lon, acts);
    if (!(data as unknown[]).length && !usi.length && acts.length) throw e; // no signal and nothing saved for this area
  }
  const out: NearbyRef[] = [];
  const seen = new Set<string>();
  if (Array.isArray(data)) {
    for (const r of data as Record<string, unknown>[]) {
      const sig = String(r.activity ?? ''), ref = String(r.id ?? '');
      if (!acts.includes(sig) || !ref || typeof r.latitude !== 'number' || typeof r.longitude !== 'number' || seen.has(`${sig}|${ref}`)) continue;
      seen.add(`${sig}|${ref}`);
      const distM = distanceMiles([lat, lon], [r.latitude, r.longitude]) * 1609.344;
      const rule = RULES[sig] ?? { likelyM: 500, note: '' };
      if (distM > 10_000) continue;
      out.push({ sig, ref, name: cleanName(r.name), distM, likely: distM <= rule.likelyM, note: rule.note, lat: r.latitude, lon: r.longitude });
      cache[k(sig, ref)] = { status: 'found', name: cleanName(r.name), lat: r.latitude, lon: r.longitude };
    }
  }
  for (const isl of usi) {
    if (Math.abs(isl.lat - lat) > d || Math.abs(isl.lon - lon) > d * 1.5) continue;
    const distM = distanceMiles([lat, lon], [isl.lat, isl.lon]) * 1609.344;
    if (distM > 10_000 || seen.has(`USI|${isl.ref}`)) continue;
    seen.add(`USI|${isl.ref}`);
    // The point is the middle of the island: on a big island you can be well away from it and still on it.
    out.push({ sig: 'USI', ref: isl.ref, name: isl.name, distM, likely: distM <= 300, lat: isl.lat, lon: isl.lon,
      note: isl.kind ? `${USI_KIND[isl.kind]}: part of the station on the island` : 'Not qualified yet: the first operation needs 15 QSOs and a number from the USI qualifications manager' });
    cache[k('USI', isl.ref)] = { status: 'found', name: isl.name, lat: isl.lat, lon: isl.lon };
  }
  persist();
  if (programs.includes('Tiles')) {
    const grid = latLonToGrid(lat, lon);
    out.push({ sig: 'Tiles', ref: grid, name: `Grid square ${grid}`, distM: 0, likely: true, note: 'Your 6-character grid square', lat, lon });
  }
  // Closest first (your own grid square, distance 0, at the top); the same distance: by program order.
  return out.sort((a, b) => a.distM - b.distM || programs.indexOf(a.sig) - programs.indexOf(b.sig));
}
