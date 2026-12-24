// Sync: read the copy in Google Drive, merge it with this device's (src/sync/state.ts), put the result here and
// back in Drive. Runs a little after changes, every 10 minutes, when the app comes back to the front, and on request.
import type { Qso } from '../log/qso';
import { seal, unseal } from './crypto';
import { fileVersion, findFile, googleToken, readFile, writeFile } from './drive';
import {
  applyMerged, emptyMeta, hash, localDoc, merge, mergeSecrets, metaFromMerged, secretPaths, setPath, stamp, SYNC_STORES,
  type LocalMeta, type LocalState, type Stamped, type SyncDoc,
} from './state';

export const SYNC_FILE = 'ditdahdeck-sync.json', HISTORY_FILE = 'ditdahdeck-history.json';
const META_KEY = 'ditdahdeck.sync.meta', PASS_KEY = 'ditdahdeck.sync.pass', HIST_KEY = 'ditdahdeck.sync.hist';

export interface SyncSettings {
  on: boolean;
  /** This device's name, shown on the others ("Mac", "Phone", "Tablet"). */
  device: string;
  /** Also sync passwords and API keys, sealed with the passphrase. */
  secrets: boolean;
  email: string;
  lastAt: number;
  lastNote: string;
}
export const defaultSync = (): SyncSettings => ({ on: false, device: '', secrets: false, email: '', lastAt: 0, lastNote: '' });

export interface SyncDeps {
  settings: () => Record<string, unknown> & { sync: SyncSettings };
  saveSettings: () => void;
  qsos: () => Qso[];
  /** Put the merged log in place (saved, shown). */
  setQsos: (list: Qso[]) => void;
  /** Settings that changed (already written into settings()): redraw what depends on them. */
  settingsChanged: (keys: string[]) => void;
  /** Saved lists that changed (already written to storage): reload them. */
  storesChanged: (keys: string[]) => void;
  /** The imported logs (ADIF files from other apps): their QSOs and the list of files. */
  history: () => Promise<{ qsos: Qso[]; files: unknown[] }>;
  setHistory: (h: { qsos: Qso[]; files: unknown[] }) => Promise<void>;
  defaultDevice: string;
  /** Google Drive (replaced in tests). */
  drive?: DriveApi;
}
export interface DriveApi {
  token: typeof googleToken; find: typeof findFile; version: typeof fileVersion; read: typeof readFile; write: typeof writeFile;
}
const realDrive: DriveApi = { token: googleToken, find: findFile, version: fileVersion, read: readFile, write: writeFile };

// ---- the passphrase stays on this device, outside the settings (so it's never exported or synced) ----
export const getPass = () => { try { return localStorage.getItem(PASS_KEY) ?? ''; } catch { return ''; } };
export const setPass = (p: string) => { try { if (p) localStorage.setItem(PASS_KEY, p); else localStorage.removeItem(PASS_KEY); } catch { /* storage off */ } };

const loadMeta = (): LocalMeta => { try { return { ...emptyMeta(), ...JSON.parse(localStorage.getItem(META_KEY) ?? '{}') }; } catch { return emptyMeta(); } };
const saveMeta = (m: LocalMeta) => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* full */ } };

function localState(d: SyncDeps): LocalState {
  const stores: Record<string, string | null> = {};
  for (const k of Object.keys(SYNC_STORES)) { try { stores[k] = localStorage.getItem(k); } catch { stores[k] = null; } }
  return { qsos: d.qsos(), settings: d.settings(), stores };
}

export interface SyncResult { added: number; changed: number; removed: number; settings: string[]; note: string }

export function initSync(d: SyncDeps) {
  const S = () => d.settings().sync;
  const G = d.drive ?? realDrive;
  let running: Promise<SyncResult> | null = null;
  let soonTimer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(busy: boolean, note: string) => void>();
  const tell = (busy: boolean, note = S().lastNote) => listeners.forEach((f) => f(busy, note));

  let applying = false;
  /** Note local changes now (so their times are when they happened, not when sync next runs). True if anything changed. */
  function track(): boolean {
    const before = loadMeta(), after = stamp(before, localState(d), Date.now());
    const changed = JSON.stringify(after) !== JSON.stringify(before);
    if (changed) saveMeta(after);
    return changed;
  }

  async function syncOnce(interactive: boolean): Promise<SyncResult> {
    const s = S();
    const tok = await G.token(interactive);
    if (tok.email && s.email !== tok.email) { s.email = tok.email; d.saveSettings(); }
    const now = Date.now();
    let meta = stamp(loadMeta(), localState(d), now);
    saveMeta(meta);
    const by = s.device || d.defaultDevice;
    const pass = s.secrets ? getPass() : '';

    for (let attempt = 0; attempt < 3; attempt++) {
      const st = localState(d);
      const mine = localDoc(meta, st, now, by);
      const file = await G.find(tok.token, SYNC_FILE);
      let remote: SyncDoc | null = null;
      if (file) { try { remote = JSON.parse(await G.read(tok.token, file.id)) as SyncDoc; } catch { remote = null; } }
      if (remote && remote.v !== 1) throw new Error('The copy in Google Drive is from a newer DitDahDeck: update this device first.');
      const merged = remote ? merge(mine, remote) : mine;

      // Passwords and keys: merge if this device has the passphrase; otherwise keep whatever's in Drive as it is.
      let secrets: Record<string, Stamped<string>> | null = null, secretNote = '';
      if (pass) {
        const localSec: Record<string, Stamped<string>> = {};
        for (const [p, v] of Object.entries(secretPaths(st.settings))) localSec[p] = { v, mod: meta.secrets[p]?.mod ?? now };
        let remoteSec: Record<string, Stamped<string>> = {};
        if (remote?.secrets) {
          try { remoteSec = await unseal<Record<string, Stamped<string>>>(remote.secrets, pass); }
          catch { secretNote = ' Passwords and keys weren\'t synced: the passphrase here doesn\'t match the one used on your other devices.'; }
        }
        if (!secretNote) {
          secrets = mergeSecrets(localSec, remoteSec);
          // Re-lock only if something changed (each locking looks different, so it would always look like a change).
          merged.secrets = remote?.secrets && hash(secrets) === hash(remoteSec) ? remote.secrets : await seal(secrets, pass);
        }
      }

      // Write back first, only if nobody else wrote in the meantime; then change things here.
      // Write only if the contents differ (not just the time and device name on it).
      const outText = JSON.stringify(merged);
      const same = remote && hash({ ...merged, at: 0, by: '' }) === hash({ ...remote, at: 0, by: '' });
      if (!same) {
        if (file && (await G.version(tok.token, file.id)) !== file.version) continue;   // someone else just synced: again
        await G.write(tok.token, SYNC_FILE, outText, file?.id);
      }
      const ap = applyMerged(st, merged);
      if (secrets) {
        const cur = secretPaths(st.settings);
        for (const [p, e] of Object.entries(secrets)) {
          if (cur[p] === e.v) continue;
          const top = p.split('.')[0];
          if (!(top in ap.settings)) ap.settings[top] = structuredClone(st.settings[top] ?? {});
          setPath(ap.settings, p, e.v);
          if (!ap.settingsChanged.includes(top)) ap.settingsChanged.push(top);
        }
      }
      const storeKeys = Object.keys(ap.stores);
      applying = true;
      try {
        if (ap.added || ap.changed || ap.removed) d.setQsos(ap.qsos);
        if (ap.settingsChanged.length) { Object.assign(d.settings(), ap.settings); d.saveSettings(); d.settingsChanged(ap.settingsChanged); }
        for (const k of storeKeys) { try { localStorage.setItem(k, ap.stores[k]); } catch { /* full */ } }
        if (storeKeys.length) d.storesChanged(storeKeys);
      } finally { setTimeout(() => { applying = false; }, 0); }
      meta = metaFromMerged(merged, secrets, meta);
      saveMeta(meta);
      await syncHistory(tok.token);
      const parts = [ap.added && `${ap.added} new QSO${ap.added === 1 ? '' : 's'}`, ap.changed && `${ap.changed} changed`, ap.removed && `${ap.removed} deleted`, ap.settingsChanged.length && 'settings updated'].filter(Boolean);
      const note = `${parts.length ? parts.join(', ') : 'Up to date'}${remote && remote.by !== by ? ` (last change from ${remote.by})` : ''}.${secretNote}`;
      s.lastAt = Date.now(); s.lastNote = note; d.saveSettings();
      return { added: ap.added, changed: ap.changed, removed: ap.removed, settings: ap.settingsChanged, note };
    }
    throw new Error('Another device kept syncing at the same moment; try again in a minute.');
  }

  /** The imported-log history (ADIF files from other apps) as one file: the newer copy wins. */
  async function syncHistory(tok: string) {
    const list = await d.history();
    const h = hash([list.qsos.map((q) => q.id), list.files]);
    let last = { h: '', mod: 0, at: 0 };
    try { last = { ...last, ...JSON.parse(localStorage.getItem(HIST_KEY) ?? '') }; } catch { /* first time */ }
    const changedHere = last.h !== h;
    const mod = changedHere ? Date.now() : last.mod;
    const remember = (hh: string, m: number) => localStorage.setItem(HIST_KEY, JSON.stringify({ h: hh, mod: m, at: Date.now() }));
    const file = await G.find(tok, HISTORY_FILE);
    // Read Drive's copy only if it changed since this device last read or wrote it.
    if (file && Date.parse(file.modifiedTime) > last.at + 1000) {
      let remote: { mod: number; history: { qsos: Qso[]; files: unknown[] } } | null = null;
      try { remote = JSON.parse(await G.read(tok, file.id)); } catch { /* unreadable */ }
      if (remote?.history && remote.mod > mod) {
        await d.setHistory(remote.history);
        remember(hash([remote.history.qsos.map((q) => q.id), remote.history.files]), remote.mod);
        return;
      }
    }
    if (changedHere || (!file && list.qsos.length)) {
      if (list.qsos.length || file) await G.write(tok, HISTORY_FILE, JSON.stringify({ mod, history: list }), file?.id);
    }
    remember(h, mod);
  }

  async function now(interactive = false): Promise<SyncResult> {
    if (running) return running;
    tell(true, 'Syncing…');
    running = syncOnce(interactive).then((r) => { tell(false, r.note); return r; }, (e: Error) => {
      const note = /expired|Not signed in|sign in/i.test(e.message) ? 'Sign in to Google again to keep syncing.' : `Couldn't sync: ${e.message}`;
      S().lastNote = note; d.saveSettings(); tell(false, note);
      throw e;
    }).finally(() => { running = null; });
    return running;
  }

  /** A change was made here: note it, and sync in a little while. */
  function soon(delayMs = 45_000) {
    if (!S().on || applying || running) return;
    if (!track()) return;
    if (soonTimer) clearTimeout(soonTimer);
    soonTimer = setTimeout(() => { soonTimer = null; void now().catch(() => {}); }, delayMs);
  }

  setInterval(() => { if (S().on && navigator.onLine) void now().catch(() => {}); }, 10 * 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S().on && Date.now() - S().lastAt > 2 * 60_000) void now().catch(() => {});
  });
  window.addEventListener('online', () => { if (S().on) soon(5000); });
  setTimeout(() => { if (S().on) void now().catch(() => {}); }, 15_000);

  return {
    now, soon, track,
    onStatus: (f: (busy: boolean, note: string) => void) => { listeners.add(f); },
    /** Start syncing on this device (signs in). */
    async turnOn() {
      S().on = true; if (!S().device) S().device = d.defaultDevice; d.saveSettings();
      track();
      return now(true);
    },
  };
}
