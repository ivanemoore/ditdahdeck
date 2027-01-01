// Sync between devices: what's shared, how changes are tracked and how two copies are merged.
//
// Shared: the log (QSO by QSO, deletions too), settings except the ones that belong to one radio or one device,
// and a few other saved lists (trips, plans, activation summaries, park lists, what's been uploaded where,
// confirmations, calendar and Cabrillo choices). Passwords and API keys only travel encrypted (src/sync/crypto.ts),
// and only if the user turns that on.
//
// Every shared item carries the time it last changed on the device that changed it. Merging keeps the newer one of
// each item, so a QSO logged on the phone and another logged on the Mac both survive, an edit wins over an older
// copy, and a deletion wins over an older copy of the QSO. This file is pure (no storage, no network) so it can
// be tested; src/sync/engine.ts does the reading and writing.
import type { Qso } from '../log/qso';
import { qsoKey } from '../log/history';

/** Settings that belong to one radio or one device and never leave it. */
export const DEVICE_KEYS = new Set([
  'rig', 'rigAuto', 'baudRate', 'audioRate', 'stopBits', 'catPort', 'cwKey', 'serialLines', 'ptt', 'manualRig', 'profiles', 'activeProfile',
  'bandMemory', 'powerWarnW', 'autoReconnect', 'keepAwake', 'ft8', 'ft8Mode', 'opMode', 'udp', 'companion', 'phone',
  'desktop', 'display', 'layout', 'splits', 'filtersCollapsed', 'settingsTab', 'bandMapZoom', 'backup', 'setupDone',
  'esm', 'sync', 'stats',
  // Each computer's own sound cards by name, and how fast it reads the radio (Bluetooth on a phone, USB on a Mac).
  'audioByRig', 'pollRate',
  // The waterfall's sound card is a device id that only means something on this computer (another one's id, or
  // "default", made the Mac listen to its own microphone).
  'waterfall',
  // The rotator is the shack's (a phone would try its host), and QSO recordings stay on the device that made them.
  'rotator', 'qsoAudio',
]);

/** Other saved lists that are shared, and how two copies combine. */
export const SYNC_STORES: Record<string, 'newest' | 'union'> = {
  'ditdahdeck.uploads.v1': 'union',       // which QSOs went to QRZ, Club Log, LoTW…: both devices' uploads count
  'ditdahdeck.lotwconf.v1': 'union',      // LoTW confirmations
  'ditdahdeck.eqslconf.v1': 'union',      // eQSL confirmations
  'ditdahdeck.trips.v1': 'newest',
  'ditdahdeck.plans.v1': 'newest',
  'ditdahdeck.actsummaries.v1': 'newest',
  'ditdahdeck.huntedParks.v1': 'newest',
  'ditdahdeck.huntedRefs.v1': 'newest',
  'ditdahdeck.activatedParks.v1': 'newest',
  'ditdahdeck.cal.v1': 'newest',
  'ditdahdeck.cab.v1': 'newest',
};

/** Setting names that hold a password, key or similar (same rule the diagnostics report uses to leave them out). */
export const SECRET = /(key|pass|password|pwd|pin|secret|token|api|email)$/i;

export interface Stamped<T> { v: T; mod: number }
export interface QsoEntry { q?: Qso; del?: true; mod: number }
/** Encrypted passwords and keys: { path: Stamped<string> } as JSON, sealed with the user's passphrase. */
export interface Sealed { salt: string; iv: string; data: string }

export interface SyncDoc {
  v: 1;
  /** When it was written, and by which device (a name the user recognises). */
  at: number;
  by: string;
  qsos: Record<string, QsoEntry>;
  /** Imported logs (ADIF from other apps), by contact (call, band, mode, time), since the same file imported on two
   *  devices gives different ids. Joined like the log: nothing is lost because one device has none. */
  hist?: Record<string, QsoEntry>;
  /** The list of imported files (name, count, when), joined. */
  histFiles?: { name: string; count: number; at: string }[];
  settings: Record<string, Stamped<unknown>>;
  stores: Record<string, Stamped<string>>;
  secrets?: Sealed;
}

/** What this device knows about its own items: a fingerprint of each and when it last changed. */
export interface LocalMeta {
  qsos: Record<string, { h: string; mod: number }>;
  del: Record<string, number>;
  settings: Record<string, { h: string; mod: number }>;
  stores: Record<string, { h: string; mod: number }>;
  secrets: Record<string, { h: string; mod: number }>;
  hist?: Record<string, { h: string; mod: number }>;
  hdel?: Record<string, number>;
  /** When this device first finished a sync. Until then its settings count as older than the copy in Drive. */
  synced?: number;
}
export const emptyMeta = (): LocalMeta => ({ qsos: {}, del: {}, settings: {}, stores: {}, secrets: {}, hist: {}, hdel: {} });

/** JSON with object keys sorted, so the same value always gives the same text (key order differs between devices). */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => (v as Obj)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Obj)[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** A short fingerprint of a value (FNV-1a over its sorted JSON). */
export function hash(v: unknown): string {
  const s = typeof v === 'string' ? v : canon(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

// ---------- settings: shared part, secrets, device part ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** The shared settings, one entry per top-level setting, with passwords and keys taken out. */
export function publicSettings(s: Obj): Obj {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (!isObj(v)) return v;
    const out: Obj = {};
    for (const [k, x] of Object.entries(v)) if (!(SECRET.test(k) && typeof x === 'string')) out[k] = strip(x);
    return out;
  };
  const out: Obj = {};
  for (const [k, v] of Object.entries(s)) if (!DEVICE_KEYS.has(k) && !(SECRET.test(k) && typeof v === 'string')) out[k] = strip(v);
  return out;
}

/** Passwords and keys in the shared settings, by path ("uploads.qrzKey"). Arrays (macros, profiles) are skipped. */
export function secretPaths(s: Obj): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (v: unknown, path: string) => {
    if (!isObj(v)) return;
    for (const [k, x] of Object.entries(v)) {
      const p = path ? `${path}.${k}` : k;
      if (!path && DEVICE_KEYS.has(k)) continue;
      if (SECRET.test(k) && typeof x === 'string') out[p] = x;
      else if (isObj(x)) walk(x, p);
    }
  };
  walk(s, '');
  return out;
}

/** Put a shared setting's new value in, keeping this device's passwords and keys inside it. */
export function withLocalSecrets(incoming: unknown, local: unknown): unknown {
  if (!isObj(incoming) || !isObj(local)) return incoming;
  const out: Obj = { ...incoming };
  for (const [k, x] of Object.entries(local)) {
    if (SECRET.test(k) && typeof x === 'string') out[k] = x;
    else if (isObj(x) && isObj(out[k])) out[k] = withLocalSecrets(out[k], x);
  }
  return out;
}

export function setPath(o: Obj, path: string, value: string) {
  const parts = path.split('.');
  let cur: Obj = o;
  for (const p of parts.slice(0, -1)) { if (!isObj(cur[p])) cur[p] = {}; cur = cur[p] as Obj; }
  cur[parts[parts.length - 1]] = value;
}

// ---------- tracking local changes ----------

export interface LocalState {
  qsos: Qso[];
  /** Imported logs; left out (undefined) while they haven't loaded yet, so they're never taken as "none". */
  hist?: Qso[];
  histFiles?: { name: string; count: number; at: string }[];
  settings: Obj;
  stores: Record<string, string | null>;
}

/** Compare what's here now with what was here last time; anything new or different gets the time `now`. */
export function stamp(meta: LocalMeta, st: LocalState, now: number): LocalMeta {
  const m: LocalMeta = { qsos: {}, del: { ...meta.del }, settings: {}, stores: {}, secrets: {}, hist: {}, hdel: { ...(meta.hdel ?? {}) }, synced: meta.synced };
  if (st.hist) {
    for (const q of st.hist) {
      const k = qsoKey(q), h = hash(q), old = meta.hist?.[k];
      m.hist![k] = old && old.h === h ? old : { h, mod: now };
      delete m.hdel![k];
    }
    for (const k of Object.keys(meta.hist ?? {})) if (!m.hist![k]) m.hdel![k] = now;
  } else { m.hist = { ...(meta.hist ?? {}) }; }
  for (const q of st.qsos) {
    const h = hash(q), old = meta.qsos[q.id];
    m.qsos[q.id] = old && old.h === h ? old : { h, mod: now };
    delete m.del[q.id];
  }
  for (const id of Object.keys(meta.qsos)) if (!m.qsos[id]) m.del[id] = now;
  const pub = publicSettings(st.settings);
  for (const [k, v] of Object.entries(pub)) { const h = hash(v), old = meta.settings[k]; m.settings[k] = old && old.h === h ? old : { h, mod: now }; }
  for (const [p, v] of Object.entries(secretPaths(st.settings))) { const h = hash(v), old = meta.secrets[p]; m.secrets[p] = old && old.h === h ? old : { h, mod: now }; }
  for (const [k, v] of Object.entries(st.stores)) {
    if (v == null) continue;
    const h = hash(v), old = meta.stores[k];
    m.stores[k] = old && old.h === h ? old : { h, mod: now };
  }
  // Deletions are remembered for 180 days, long enough for every device to hear about them.
  for (const [id, t] of Object.entries(m.del)) if (now - t > 180 * 86_400_000) delete m.del[id];
  for (const [id, t] of Object.entries(m.hdel!)) if (now - t > 180 * 86_400_000) delete m.hdel![id];
  return m;
}

/** This device's copy as a sync document (secrets are added by the engine, encrypted). */
export function localDoc(meta: LocalMeta, st: LocalState, now: number, by: string): SyncDoc {
  const qsos: Record<string, QsoEntry> = {};
  for (const q of st.qsos) qsos[q.id] = { q, mod: meta.qsos[q.id]?.mod ?? now };
  for (const [id, mod] of Object.entries(meta.del)) if (!qsos[id]) qsos[id] = { del: true, mod };
  const settings: Record<string, Stamped<unknown>> = {};
  for (const [k, v] of Object.entries(publicSettings(st.settings))) settings[k] = { v, mod: meta.settings[k]?.mod ?? now };
  const stores: Record<string, Stamped<string>> = {};
  for (const [k, v] of Object.entries(st.stores)) if (v != null) stores[k] = { v, mod: meta.stores[k]?.mod ?? now };
  const doc: SyncDoc = { v: 1, at: now, by, qsos, settings, stores };
  if (st.hist) {
    const hist: Record<string, QsoEntry> = {};
    for (const q of st.hist) { const k = qsoKey(q); hist[k] = { q, mod: meta.hist?.[k]?.mod ?? now }; }
    for (const [k, mod] of Object.entries(meta.hdel ?? {})) if (!hist[k]) hist[k] = { del: true, mod };
    doc.hist = hist;
    doc.histFiles = st.histFiles ?? [];
  }
  return doc;
}

// ---------- merging two copies ----------

/** Two copies of a "union" store combined: lists are joined, `since` keeps the later date, everything else newest. */
export function unionStore(a: string, b: string): string {
  try {
    const x = JSON.parse(a), y = JSON.parse(b);
    const join = (p: unknown, q: unknown): unknown => {
      if (Array.isArray(p) && Array.isArray(q)) return [...new Set([...p, ...q].map((e) => JSON.stringify(e)))].map((e) => JSON.parse(e));
      if (isObj(p) && isObj(q)) {
        const out: Obj = { ...p };
        for (const [k, v] of Object.entries(q)) out[k] = k in p ? (k === 'since' ? (String(p[k]) > String(v) ? p[k] : v) : join(p[k], v)) : v;
        return out;
      }
      return q ?? p;
    };
    return JSON.stringify(join(x, y));
  } catch { return b; }
}

const newer = <T extends { mod: number }>(a: T | undefined, b: T | undefined): T | undefined => (!a ? b : !b ? a : b.mod > a.mod ? b : a);

/** The two copies merged: the newer of every QSO, setting and store (union stores joined). */
function mergeEntries(a: Record<string, QsoEntry>, b: Record<string, QsoEntry>): Record<string, QsoEntry> {
  const out: Record<string, QsoEntry> = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[id], y = b[id];
    // Same time: a deletion wins (a QSO deleted on one device shouldn't come back).
    out[id] = x && y && x.mod === y.mod ? (x.del ? x : y) : newer(x, y)!;
  }
  return out;
}
const joinFiles = (a: SyncDoc['histFiles'] = [], b: SyncDoc['histFiles'] = []) => {
  const seen = new Map<string, NonNullable<SyncDoc['histFiles']>[number]>();
  for (const f of [...a, ...b]) seen.set(`${f.name}|${f.at}`, f);
  return [...seen.values()].sort((x, y) => (x.at < y.at ? -1 : 1));
};

export function merge(a: SyncDoc, b: SyncDoc): SyncDoc {
  const qsos = mergeEntries(a.qsos, b.qsos);
  const settings: Record<string, Stamped<unknown>> = {};
  for (const k of new Set([...Object.keys(a.settings), ...Object.keys(b.settings)])) settings[k] = newer(a.settings[k], b.settings[k])!;
  const stores: Record<string, Stamped<string>> = {};
  for (const k of new Set([...Object.keys(a.stores), ...Object.keys(b.stores)])) {
    const x = a.stores[k], y = b.stores[k];
    stores[k] = SYNC_STORES[k] === 'union' && x && y ? { v: unionStore(x.v, y.v), mod: Math.max(x.mod, y.mod) } : newer(x, y)!;
  }
  const out: SyncDoc = { v: 1, at: Math.max(a.at, b.at), by: b.at > a.at ? b.by : a.by, qsos, settings, stores, secrets: a.secrets ?? b.secrets };
  if (a.hist || b.hist) { out.hist = mergeEntries(a.hist ?? {}, b.hist ?? {}); out.histFiles = joinFiles(a.histFiles, b.histFiles); }
  return out;
}

/** Merge two sets of passwords/keys (decrypted), newest of each. */
export function mergeSecrets(a: Record<string, Stamped<string>>, b: Record<string, Stamped<string>>): Record<string, Stamped<string>> {
  const out: Record<string, Stamped<string>> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = newer(a[k], b[k])!;
  return out;
}

export interface Applied {
  qsos: Qso[];
  /** New values for top-level settings (secrets kept from this device). */
  settings: Obj;
  /** Stores whose saved text changed. */
  stores: Record<string, string>;
  added: number; changed: number; removed: number; settingsChanged: string[];
  /** The imported logs after the merge, if they changed here (undefined: leave them as they are). */
  hist?: { qsos: Qso[]; files: NonNullable<SyncDoc['histFiles']> };
  histAdded: number;
}

/** What changes here after a merge, in the order the log already has (new QSOs sorted in by time). */
export function applyMerged(st: LocalState, merged: SyncDoc): Applied {
  const local = new Map(st.qsos.map((q) => [q.id, q]));
  let added = 0, changed = 0, removed = 0;
  const kept: Qso[] = [];
  for (const q of st.qsos) {
    const e = merged.qsos[q.id];
    if (!e || e.del) { if (e?.del) { removed++; continue; } kept.push(q); continue; }
    if (e.q && hash(e.q) !== hash(q)) { changed++; kept.push(e.q); } else kept.push(q);
  }
  const fresh: Qso[] = [];
  for (const [id, e] of Object.entries(merged.qsos)) if (!e.del && e.q && !local.has(id)) { fresh.push(e.q); added++; }
  const qsos = fresh.length ? [...kept, ...fresh].sort((x, y) => (x.timeOn < y.timeOn ? -1 : x.timeOn > y.timeOn ? 1 : 0)) : kept;
  const settings: Obj = {}, settingsChanged: string[] = [];
  const pub = publicSettings(st.settings);
  for (const [k, e] of Object.entries(merged.settings)) {
    if (DEVICE_KEYS.has(k)) continue;
    if (hash(pub[k]) !== hash(e.v)) { settings[k] = withLocalSecrets(e.v, st.settings[k]); settingsChanged.push(k); }
  }
  const stores: Record<string, string> = {};
  for (const [k, e] of Object.entries(merged.stores)) if (k in SYNC_STORES && st.stores[k] !== e.v) stores[k] = e.v;
  let hist: Applied['hist'], histAdded = 0;
  if (st.hist && merged.hist) {
    const mine = new Map(st.hist.map((q) => [qsoKey(q), q]));
    const list: Qso[] = [];
    let changedH = false;
    for (const [k, e] of Object.entries(merged.hist)) {
      if (e.del || !e.q) { if (mine.has(k)) changedH = true; continue; }
      const here = mine.get(k);
      if (!here) { histAdded++; changedH = true; list.push(e.q); }
      else if (hash(here) !== hash(e.q)) { changedH = true; list.push(e.q); }
      else list.push(here);
    }
    const files = merged.histFiles ?? [];
    if (changedH || hash(files) !== hash(st.histFiles ?? [])) hist = { qsos: list.sort((x, y) => (x.timeOn < y.timeOn ? -1 : x.timeOn > y.timeOn ? 1 : 0)), files };
  }
  return { qsos, settings, stores, added, changed, removed, settingsChanged, hist, histAdded };
}

/** After applying a merge, this device's meta matches it (so nothing that came in looks like a local change). */
export function metaFromMerged(merged: SyncDoc, secrets: Record<string, Stamped<string>> | null, prev: LocalMeta): LocalMeta {
  const m: LocalMeta = { qsos: {}, del: {}, settings: {}, stores: {}, secrets: secrets ? {} : { ...prev.secrets }, hist: {}, hdel: {}, synced: prev.synced };
  for (const [id, e] of Object.entries(merged.qsos)) { if (e.del) m.del[id] = e.mod; else if (e.q) m.qsos[id] = { h: hash(e.q), mod: e.mod }; }
  if (merged.hist) for (const [k, e] of Object.entries(merged.hist)) { if (e.del) m.hdel![k] = e.mod; else if (e.q) m.hist![k] = { h: hash(e.q), mod: e.mod }; }
  else { m.hist = { ...(prev.hist ?? {}) }; m.hdel = { ...(prev.hdel ?? {}) }; }
  for (const [k, e] of Object.entries(merged.settings)) m.settings[k] = { h: hash(e.v), mod: e.mod };
  for (const [k, e] of Object.entries(merged.stores)) m.stores[k] = { h: hash(e.v), mod: e.mod };
  if (secrets) for (const [k, e] of Object.entries(secrets)) m.secrets[k] = { h: hash(e.v), mod: e.mod };
  return m;
}
