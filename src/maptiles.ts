// Map tiles for places without signal. Every tile you look at is kept on the device and used when the network
// is gone. This is ordinary caching of what you view: DitDahDeck never bulk-downloads map areas, because
// OpenStreetMap's tile servers are volunteer-run and their usage policy discourages it. To have a park's map
// offline, look at it (zoomed the way you'll want it) before you leave.
// Storage: the Cache API where it works, otherwise IndexedDB (the Mac app's file:// pages can't always use the
// Cache API).
import L from 'leaflet';
export { tilesAlong, tilesFor } from './tilemath';

// Keeps its RigDeck-era name so map tiles already saved for offline use aren't lost (it's never shown anywhere).
const CACHE = 'rigdeck-tiles-v1';
const DB = 'ditdahdeck-tiles';
const STORE = 'tiles';
let keepDays = 90;
export function setTileKeepDays(d: number) { keepDays = Math.max(1, d); }

interface Store {
  get(url: string): Promise<{ blob: Blob; at: number } | null>;
  put(url: string, blob: Blob): Promise<void>;
  stats(): Promise<{ count: number; bytes: number }>;
  clear(): Promise<void>;
}

function cacheApiStore(): Store {
  return {
    async get(url) {
      const r = await (await caches.open(CACHE)).match(url);
      return r ? { blob: await r.blob(), at: Number(r.headers.get('x-rd-at') ?? 0) } : null;
    },
    async put(url, blob) {
      await (await caches.open(CACHE)).put(url, new Response(blob, { headers: { 'content-type': blob.type, 'x-rd-at': String(Date.now()) } }));
    },
    async stats() {
      const c = await caches.open(CACHE);
      const keys = await c.keys();
      let bytes = 0;
      for (const k of keys.slice(0, 3000)) { const r = await c.match(k); if (r) bytes += Number(r.headers.get('content-length')) || (await r.clone().blob()).size; }
      return { count: keys.length, bytes: keys.length > 3000 ? Math.round((bytes / 3000) * keys.length) : bytes };
    },
    async clear() { await caches.delete(CACHE); },
  };
}

function idbStore(): Store {
  let dbp: Promise<IDBDatabase> | null = null;
  const db = () => (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
    const d = await db();
    return new Promise<T>((res, rej) => { const q = f(d.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  };
  return {
    async get(url) { return (await tx('readonly', (s) => s.get(url))) as { blob: Blob; at: number } | null ?? null; },
    async put(url, blob) { await tx('readwrite', (s) => s.put({ blob, at: Date.now() }, url)); },
    async stats() {
      const all = (await tx('readonly', (s) => s.getAll())) as { blob: Blob }[];
      return { count: all.length, bytes: all.reduce((n, x) => n + (x.blob?.size ?? 0), 0) };
    },
    async clear() { await tx('readwrite', (s) => s.clear()); },
  };
}

let storeP: Promise<Store | null> | null = null;
/** The storage that works here (tried once). */
function store(): Promise<Store | null> {
  return (storeP ??= (async () => {
    try { if ('caches' in window) { await caches.open(CACHE); return cacheApiStore(); } } catch { /* not allowed here */ }
    try { if ('indexedDB' in window) { const s = idbStore(); await s.stats(); return s; } } catch { /* none */ }
    return null;
  })());
}

/** Load a tile: the kept copy when it's fresh (or when offline), otherwise the network, keeping a copy. */
async function loadTile(url: string): Promise<Blob | null> {
  const s = await store();
  if (!s) return null;
  const kept = await s.get(url).catch(() => null);
  const fresh = kept && Date.now() - kept.at < keepDays * 86_400_000;
  if (kept && (fresh || !navigator.onLine)) return kept.blob;
  const net = await fetch(url, { mode: 'cors' }).catch(() => null);
  if (net?.ok) { const blob = await net.blob(); await s.put(url, blob).catch(() => undefined); return blob; }
  return kept?.blob ?? null; // stale but better than nothing
}

export const CachedTiles = L.TileLayer.extend({
  createTile(this: L.TileLayer, coords: L.Coords, done: L.DoneCallback) {
    const img = document.createElement('img');
    img.alt = '';
    const url = this.getTileUrl(coords);
    const direct = () => { img.onerror = () => done(new Error('tile'), img); img.onload = () => done(undefined, img); img.src = url; };
    void loadTile(url).then((blob) => {
      if (!blob) { direct(); return; }
      const obj = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(obj); done(undefined, img); };
      img.onerror = () => { URL.revokeObjectURL(obj); done(new Error('tile'), img); };
      img.src = obj;
    }).catch(direct);
    return img;
  },
}) as unknown as new (url: string, o: L.TileLayerOptions) => L.TileLayer;

export async function tileCacheStats() { const s = await store(); return s ? s.stats() : null; }
export async function clearTileCache() { const s = await store(); await s?.clear(); }

/** Download and keep the map tiles for an area, for use without a connection (a trip into the hills). */
export async function prefetchTiles(template: string, tiles: { z: number; x: number; y: number }[], onProgress: (done: number, total: number) => void, signal?: { cancelled: boolean }) {
  const subs = ['a', 'b', 'c'];
  let done = 0, failed = 0;
  const queue = [...tiles];
  const worker = async () => {
    while (queue.length && !signal?.cancelled) {
      const t = queue.shift()!;
      const url = template.replace('{s}', subs[(t.x + t.y) % 3]).replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)).replace('{r}', '');
      const b = await loadTile(url).catch(() => null);
      if (!b) failed++;
      onProgress(++done, tiles.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { done, failed };
}

