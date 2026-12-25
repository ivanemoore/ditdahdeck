// Offline map areas from OpenFreeMap, for a scheduled activation or a trip.
//
// OpenFreeMap allows downloads for offline use within limits: at most 3,000 tiles and 50 MB in one download,
// at most 4 requests at a time, and a larger area or long route split into several downloads that the user
// starts one by one (https://openfreemap.org/). DitDahDeck stays inside that: a download is never more than
// PART_MAX files, uses 3 requests at a time, stops at 50 MB, and a long trip becomes parts with a button each.
// OpenStreetMap's own tile servers don't allow this, so nothing here ever touches them.
import { tilesAlong, tilesFor } from './tilemath';
import { isCached, loadCached, uncache } from './mapstore';

export const OFM = 'https://tiles.openfreemap.org';
/** Settings → Display → Map style. 'dark' is OpenFreeMap's Dark, brightened (vectormap.ts); 'light' is Positron. */
export type MapStyle = 'dark' | 'fiord' | 'liberty' | 'liberty-dim' | 'bright' | 'light';
export const MAP_STYLES: { id: MapStyle; label: string }[] = [
  { id: 'dark', label: 'Dark' }, { id: 'fiord', label: 'Fiord (slate blue)' }, { id: 'liberty', label: 'Liberty (colour, terrain)' },
  { id: 'liberty-dim', label: 'Liberty, dimmed' }, { id: 'bright', label: 'Bright (colour)' }, { id: 'light', label: 'Light (pale grey)' },
];
const STYLE_FILE: Record<MapStyle, string> = { dark: 'dark', fiord: 'fiord', liberty: 'liberty', 'liberty-dim': 'liberty', bright: 'bright', light: 'positron' };
/** OpenFreeMap's style file for each choice. */
export const styleUrl = (k: MapStyle) => `${OFM}/styles/${STYLE_FILE[k] ?? 'dark'}`;
export const OFM_STYLE = styleUrl('dark');
/**
 * One download's most tiles. OpenFreeMap allows 3,000 files and 50 MB; detailed tiles near towns average about
 * 50 kB, so 900 keeps a part under 50 MB (the download also stops at 50 MB, just in case).
 */
export const PART_MAX = 900;
export const PART_MAX_BYTES = 50 * 1024 * 1024;
const PARALLEL = 3;
/** Vector tiles stop at zoom 14 (the map draws closer zooms from them). */
const ZMAX = 14;
/** Detail around a park or a stop: about this far each way (km). */
export const AREA_KM = 8;

type Tile = { z: number; x: number; y: number };
type LatLon = { lat: number; lon: number };

/** The key a file is kept under: OpenFreeMap's tile addresses carry a weekly version, kept without it. */
export function cacheKey(url: string): string {
  return url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/_/$1');
}
const tileKey = (t: Tile) => `${OFM}/planet/_/${t.z}/${t.x}/${t.y}.pbf`;

/** A box about `km` each way around a point. */
function boxAround(p: LatLon, km: number) {
  const dLat = km / 111, dLon = km / (111 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180)));
  return { n: p.lat + dLat, s: p.lat - dLat, e: p.lon + dLon, w: p.lon - dLon };
}

/** The boxes a saved area covers ([[s, w], [n, e]] each), to outline on the map. */
export function areaBounds(a: SavedArea): [[number, number], [number, number]][] {
  return a.places.map((p) => { const b = boxAround(p, AREA_KM); return [[b.s, b.w], [b.n, b.e]]; });
}

/** Points along a line, no more than `stepKm` apart, so a corridor of tiles has no gaps. */
export function densify(points: LatLon[], stepKm = 5): LatLon[] {
  const out: LatLon[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    out.push(a);
    const b = points[i + 1];
    if (!b) break;
    const km = Math.hypot((b.lat - a.lat) * 111, (b.lon - a.lon) * 111 * Math.cos((a.lat * Math.PI) / 180));
    const n = Math.floor(km / stepKm);
    for (let k = 1; k <= n; k++) out.push({ lat: a.lat + ((b.lat - a.lat) * k) / (n + 1), lon: a.lon + ((b.lon - a.lon) * k) / (n + 1) });
  }
  return out;
}

/** The tiles for places (full detail around each) and an optional route between them (a corridor, less detail). */
export function planTiles(places: LatLon[], route: LatLon[] = []): Tile[] {
  const seen = new Set<string>();
  const out: Tile[] = [];
  const add = (ts: Tile[]) => { for (const t of ts) { const k = `${t.z}/${t.x}/${t.y}`; if (!seen.has(k)) { seen.add(k); out.push(t); } } };
  for (const p of places) add(tilesFor(boxAround(p, AREA_KM), 0, ZMAX));
  if (route.length) add(tilesAlong(densify(route), 4, 12, 1));
  return out;
}

/** Split tiles into downloads of at most `max` each, keeping nearby tiles together (sorted along the route). */
export function splitParts(tiles: Tile[], max = PART_MAX): Tile[][] {
  if (tiles.length <= max) return [tiles];
  const parts: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += max) parts.push(tiles.slice(i, i + max));
  return parts;
}

export interface SavedArea {
  id: string;
  name: string;
  at: number;
  places: LatLon[];
  route: LatLon[];
  /** Which part of a split trip (1-based) and how many parts. */
  part?: number;
  parts?: number;
  tiles: number;
  bytes: number;
  /** The activation's or trip's date (ms): the area is deleted a week after. */
  until?: number;
}
const KEY = 'ditdahdeck.offlineAreas.v1';
export function savedAreas(): SavedArea[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedArea[]; } catch { return []; }
}
function storeAreas(a: SavedArea[]) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* full */ } }
/** The tiles a saved area covers (worked out again, so nothing big is stored). */
export function areaTiles(a: SavedArea): Tile[] {
  const all = planTiles(a.places, a.route);
  return a.part && a.parts ? (splitParts(all)[a.part - 1] ?? []) : all;
}
/** Delete a saved area, keeping tiles another saved area still uses. */
export async function deleteArea(id: string) {
  const all = savedAreas();
  const gone = all.find((a) => a.id === id);
  if (!gone) return;
  const rest = all.filter((a) => a.id !== id);
  const keep = new Set(rest.flatMap((a) => areaTiles(a).map(tileKey)));
  await uncache(areaTiles(gone).map(tileKey).filter((k) => !keep.has(k)));
  storeAreas(rest);
}
export function forgetAllAreas() { storeAreas([]); }
/** Delete areas whose activation or trip was more than a week ago. */
export async function pruneAreas(now = Date.now()) {
  for (const a of savedAreas()) if (a.until && now > a.until + 7 * 86_400_000) await deleteArea(a.id);
}

/** The style plus what it needs besides tiles (tile address, icons, fonts), as [url, kept-as] pairs. */
async function styleFiles(url: string, signal?: AbortSignal): Promise<{ files: [string, string][]; tileTemplate: string; rasterTemplate?: string; rasterMax: number }> {
  const style = JSON.parse(await (await loadCached(url, url, 86_400_000, signal))!.text()) as {
    sources: Record<string, { type: string; url?: string; tiles?: string[]; maxzoom?: number }>;
    sprite: string; glyphs: string; layers: { layout?: { 'text-font'?: string[] } }[];
  };
  const files: [string, string][] = [];
  let tileTemplate = '', rasterTemplate: string | undefined, rasterMax = 0;
  for (const src of Object.values(style.sources)) {
    if (src.type === 'vector' && src.url) {
      const tj = JSON.parse(await (await loadCached(src.url, src.url, 86_400_000, signal))!.text()) as { tiles: string[] };
      tileTemplate = tj.tiles[0];
    } else if (src.type === 'raster' && src.tiles?.[0]) { rasterTemplate = src.tiles[0]; rasterMax = src.maxzoom ?? 6; }
  }
  for (const v of ['', '@2x']) for (const ext of ['.json', '.png']) files.push([`${style.sprite}${v}${ext}`, `${style.sprite}${v}${ext}`]);
  const fonts = new Set(style.layers.map((l) => l.layout?.['text-font']?.join(',')).filter(Boolean) as string[]);
  for (const f of fonts) for (const r of ['0-255', '256-511', '8192-8447']) {
    const u = style.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r);
    files.push([u, u]);
  }
  return { files, tileTemplate, rasterTemplate, rasterMax };
}

export interface Progress { done: number; total: number; bytes: number }

/**
 * Download one area (or one part of a trip) and remember it. Throws if it can't start; returns how it went.
 * `signal` cancels. Never more than PART_MAX files, PARALLEL at a time, stopping at 50 MB.
 */
export async function downloadArea(area: Omit<SavedArea, 'id' | 'at' | 'tiles' | 'bytes'>, onProgress: (p: Progress) => void, signal?: AbortSignal) {
  if (!navigator.onLine) throw new Error('No connection: connect to download maps');
  // Every map style's file, icons and fonts (a few small files: they share the tiles), so switching style works
  // without signal too.
  const { files, tileTemplate, rasterTemplate, rasterMax } = await styleFiles(styleUrl('dark'), signal);
  for (const url of new Set(MAP_STYLES.map((m) => styleUrl(m.id)))) {
    if (url === styleUrl('dark')) continue;
    const more = await styleFiles(url, signal).catch(() => null);
    if (more) for (const f of more.files) if (!files.some(([u]) => u === f[0])) files.push(f);
  }
  if (!tileTemplate) throw new Error('OpenFreeMap didn\'t answer: try again later');
  const all = planTiles(area.places, area.route);
  const tiles = area.part && area.parts ? (splitParts(all)[area.part - 1] ?? []) : all;
  const jobs: [string, string][] = [...files];
  for (const t of tiles) {
    jobs.push([tileTemplate.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)), tileKey(t)]);
    if (rasterTemplate && t.z <= rasterMax) {
      const u = rasterTemplate.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y));
      jobs.push([u, u]);
    }
  }
  if (jobs.length > 3000) throw new Error(`That's ${jobs.length} files: more than OpenFreeMap allows in one download`);
  const p: Progress = { done: 0, total: jobs.length, bytes: 0 };
  let failed = 0, tooBig = false;
  const queue = [...jobs];
  const worker = async () => {
    while (queue.length && !signal?.aborted && !tooBig) {
      const [url, key] = queue.shift()!;
      const had = await isCached(key);
      const b = await loadCached(url, key, had ? Infinity : 0, signal).catch(() => null);
      if (!b) failed++;
      else if (!had) p.bytes += b.size;
      if (p.bytes > PART_MAX_BYTES) tooBig = true;
      p.done++;
      onProgress({ ...p });
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const saved: SavedArea = { ...area, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), tiles: tiles.length, bytes: p.bytes };
  if (!signal?.aborted && p.done > 0) storeAreas([...savedAreas().filter((a) => !(a.name === area.name && a.part === area.part)), saved]);
  return { ...p, failed, cancelled: !!signal?.aborted, tooBig };
}
