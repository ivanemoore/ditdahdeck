// Offline callsign data:
//  - US licensee database built from the FCC's weekly amateur license file (name, city, state), stored in
//    IndexedDB in buckets by the first two characters, so a lookup reads one small bucket.
//  - Super Check Partial (MASTER.SCP): ~50k active contest/DX calls worldwide, for call suggestions in pile-ups.
import { idbGet, idbPut, idbPutMany } from './store';

export interface OfflineMeta { count: number; date: string; source: string }
export interface OfflineInfo { call: string; name: string; qth: string; state: string; zip: string }

/** Format of one database line: CALL|Name|City|ST|ZIP */
export const bucketOf = (call: string) => call.toUpperCase().slice(0, 2);
const cache = new Map<string, Map<string, string>>();
let meta: OfflineMeta | null | undefined;

export async function offlineMeta(): Promise<OfflineMeta | null> {
  if (meta === undefined) meta = (await idbGet<OfflineMeta>('cs:meta').catch(() => undefined)) ?? null;
  return meta;
}

/** Parse "CALL|Name|City|ST|ZIP" lines into buckets. */
export function bucketize(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end).replace(/\r$/, '');
    start = end + 1;
    const bar = line.indexOf('|');
    if (bar < 3) continue;
    const b = bucketOf(line.slice(0, bar));
    (out.get(b) ?? out.set(b, []).get(b)!).push(line);
  }
  return out;
}

export async function importOfflineText(text: string, source: string, onProgress?: (msg: string) => void): Promise<number> {
  const buckets = bucketize(text);
  let count = 0;
  const old = (await idbGet<string[]>('cs:index').catch(() => undefined)) ?? [];
  const entries: [string, unknown][] = old.filter((b) => !buckets.has(b)).map((b) => [`cs:b:${b}`, undefined]);
  let i = 0;
  for (const [b, lines] of buckets) {
    count += lines.length;
    entries.push([`cs:b:${b}`, lines.join('\n')]);
    if (entries.length >= 200) { await idbPutMany(entries.splice(0)); onProgress?.(`Saving… ${Math.round((++i * 200 / buckets.size) * 100)}%`); }
  }
  entries.push(['cs:index', [...buckets.keys()]]);
  meta = { count, date: new Date().toISOString().slice(0, 10), source };
  entries.push(['cs:meta', meta]);
  await idbPutMany(entries);
  cache.clear();
  return count;
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes); // plain text
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(ds);
  return new Response(stream).text();
}
export async function gzipText(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Everything in the database as one text (for moving it to another device). */
export async function exportOfflineText(): Promise<string> {
  const idx = (await idbGet<string[]>('cs:index')) ?? [];
  const parts: string[] = [];
  for (const b of idx) { const t = await idbGet<string>(`cs:b:${b}`); if (t) parts.push(t); }
  return parts.join('\n');
}

export async function clearOffline() {
  const idx = (await idbGet<string[]>('cs:index').catch(() => undefined)) ?? [];
  await idbPutMany([...idx.map((b) => [`cs:b:${b}`, undefined] as [string, unknown]), ['cs:index', undefined], ['cs:meta', undefined]]);
  cache.clear(); meta = null;
}

const base = (call: string) => {
  const parts = call.toUpperCase().split('/');
  return parts.sort((a, b) => (/\d/.test(b) ? 1 : 0) - (/\d/.test(a) ? 1 : 0) || b.length - a.length)[0];
};

export async function lookupOffline(call: string): Promise<OfflineInfo | null> {
  const c = base(call);
  if (c.length < 3) return null;
  const b = bucketOf(c);
  let m = cache.get(b);
  if (!m) {
    const t = await idbGet<string>(`cs:b:${b}`).catch(() => undefined);
    m = new Map();
    if (t) for (const line of t.split('\n')) { const k = line.slice(0, line.indexOf('|')); if (k) m.set(k, line); }
    cache.set(b, m);
    if (cache.size > 40) cache.delete(cache.keys().next().value!);
  }
  const line = m.get(c);
  if (!line) return null;
  const [, name = '', qth = '', state = '', zip = ''] = line.split('|');
  return { call: c, name, qth, state, zip };
}

// ---- Super Check Partial ----
let scp: string[] = [];
export async function loadScp(): Promise<number> {
  const s = await idbGet<string>('scp:list').catch(() => undefined);
  scp = s ? s.split('\n') : [];
  return scp.length;
}
export function parseScp(text: string): string[] {
  return [...new Set(text.split(/\r?\n/).map((l) => l.trim().toUpperCase()).filter((l) => l && !l.startsWith('#') && /^[A-Z0-9/]{3,}$/.test(l)))];
}
export async function saveScp(list: string[]) { scp = list; await idbPut('scp:list', list.join('\n')); await idbPut('scp:date', new Date().toISOString().slice(0, 10)); }
export const scpDate = () => idbGet<string>('scp:date').catch(() => undefined);
export const scpSize = () => scp.length;

/** Check-partial: calls containing what you've heard so far ("7ST" → K7STY…). Prefix matches first. */
export function checkPartial(partial: string, extra: Iterable<string> = [], max = 12): string[] {
  const p = partial.toUpperCase().replace(/[^A-Z0-9/]/g, '');
  if (p.length < 2) return [];
  const pre: string[] = [], mid: string[] = [];
  const seen = new Set<string>();
  const consider = (c: string) => {
    if (seen.has(c) || c === p) return;
    if (c.startsWith(p)) { pre.push(c); seen.add(c); } else if (p.length >= 3 && c.includes(p)) { mid.push(c); seen.add(c); }
  };
  for (const c of extra) consider(c.toUpperCase());
  for (const c of scp) { consider(c); if (pre.length >= max) break; }
  return [...pre, ...mid].slice(0, max);
}
