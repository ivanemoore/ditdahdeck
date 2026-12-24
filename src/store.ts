// Tiny IndexedDB key/value store (for things too big for localStorage: imported logs, voice clips).
const DB = 'ditdahdeck', OLD_DB = 'rigdeck', STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    let fresh = false;
    r.onupgradeneeded = () => { fresh = true; r.result.createObjectStore(STORE); };
    r.onsuccess = () => { const d = r.result; if (fresh) void copyOld(d).finally(() => resolve(d)); else resolve(d); };
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
/** First run under the new name: copy everything from the RigDeck-era database (keys renamed), then delete it. */
async function copyOld(d: IDBDatabase): Promise<void> {
  try {
    const names = (await indexedDB.databases?.())?.map((x) => x.name) ?? [OLD_DB];
    if (!names.includes(OLD_DB)) return;
    const old = await new Promise<IDBDatabase | null>((res) => {
      const r = indexedDB.open(OLD_DB);
      r.onupgradeneeded = () => { r.transaction?.abort(); res(null); };   // wasn't there after all
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    });
    if (!old || !old.objectStoreNames.contains(STORE)) { old?.close(); return; }
    const rows = await new Promise<[string, unknown][]>((res) => {
      const out: [string, unknown][] = [];
      const c = old.transaction(STORE).objectStore(STORE).openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push([String(cur.key), cur.value]); cur.continue(); } else res(out); };
      c.onerror = () => res(out);
    });
    old.close();
    await new Promise<void>((res, rej) => {
      const tx = d.transaction(STORE, 'readwrite');
      const s = tx.objectStore(STORE);
      for (const [k, v] of rows) s.put(v, k.startsWith('rigdeck.') ? 'ditdahdeck.' + k.slice(8) : k);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    indexedDB.deleteDatabase(OLD_DB);
  } catch { /* keep the old database if anything went wrong */ }
}
export async function idbGet<T>(key: string): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const r = d.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result as T | undefined);
    r.onerror = () => reject(r.error);
  });
}
export async function idbPut(key: string, value: unknown): Promise<void> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    if (value === undefined) tx.objectStore(STORE).delete(key); else tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
/** Write many keys in one transaction (much faster than one put per key). */
export async function idbPutMany(entries: [string, unknown][]): Promise<void> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    const s = tx.objectStore(STORE);
    for (const [k, v] of entries) { if (v === undefined) s.delete(k); else s.put(v, k); }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
