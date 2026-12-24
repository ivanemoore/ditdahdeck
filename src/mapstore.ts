// Map tiles for places without signal. Every tile you look at is kept on the device and used when the network
// is gone. Areas are downloaded ahead only from OpenFreeMap, which allows it within limits (offlinemaps.ts);
// a custom raster tile server, or OpenStreetMap's own (used only when WebGL is missing), is never bulk-downloaded.
// Storage: the Cache API where it works, otherwise IndexedDB (the Mac app's file:// pages can't always use the
// Cache API).

// Keeps its RigDeck-era name so map tiles already saved for offline use aren't lost (it's never shown anywhere).
const CACHE = 'rigdeck-tiles-v1';
const DB = 'ditdahdeck-tiles';
const STORE = 'tiles';
let keepDays = 90;
export function setTileKeepDays(d: number) { keepDays = Math.max(1, d); }

interface Store {
  get(url: string): Promise<{ blob: Blob; at: number } | null>;
  put(url: string, blob: Blob): Promise<void>;
  del(url: string): Promise<void>;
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
    async del(url) { await (await caches.open(CACHE)).delete(url); },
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
    async del(url) { await tx('readwrite', (s) => s.delete(url)); },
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

/**
 * Load a map file: the kept copy when it's fresh (or when offline), otherwise the network, keeping a copy.
 * `key` is what it's kept under (OpenFreeMap's tile addresses change weekly, so they're kept without the version);
 * `maxAgeMs` says when a kept copy is old enough to fetch again (tiles: the keep-days setting).
 */
export async function loadCached(url: string, key = url, maxAgeMs = keepDays * 86_400_000, signal?: AbortSignal): Promise<Blob | null> {
  const s = await store();
  if (!s) { const r = await fetch(url, { mode: 'cors', signal }).catch(() => null); return r?.ok ? r.blob() : null; }
  const kept = await s.get(key).catch(() => null);
  const fresh = kept && Date.now() - kept.at < maxAgeMs;
  if (kept && (fresh || !navigator.onLine)) return kept.blob;
  const net = await fetch(url, { mode: 'cors', signal }).catch(() => null);
  if (net?.ok) { const blob = await net.blob(); await s.put(key, blob).catch(() => undefined); return blob; }
  return kept?.blob ?? null; // stale but better than nothing
}
/** Is this file kept on the device? */
export async function isCached(key: string) { const s = await store(); return !!(s && (await s.get(key).catch(() => null))); }
/** Forget kept files (a deleted offline area). */
export async function uncache(keys: string[]) { const s = await store(); if (s) for (const k of keys) await s.del(k).catch(() => undefined); }

export async function tileCacheStats() { const s = await store(); return s ? s.stats() : null; }
export async function clearTileCache() { const s = await store(); await s?.clear(); }
