// Anonymous usage reports: once a day, only after the user said yes. What goes out is exactly what report() returns
// (Settings → Advanced → Usage statistics shows it). No callsign, grid, frequencies, keys or log contents.
import { STATS_URL } from './statsconfig';
import type { Settings } from './settings';
import type { Qso } from './log/qso';

export interface UsageSettings { asked: boolean; on: boolean; id: string; lastDay?: string }
export const defaultUsage = (): UsageSettings => ({ asked: false, on: false, id: '' });

const KEY = 'ditdahdeck.usage.v1';
interface Used { features: string[]; since: number; /** QSOs logged on this device since the last report, by mode. */ modeQsos?: Record<string, number> }
const read = (): Used => { try { const u = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (u && Array.isArray(u.features)) return u; } catch { /* ignore */ } return { features: [], since: Date.now() }; };
const write = (u: Used) => { try { localStorage.setItem(KEY, JSON.stringify(u)); } catch { /* ignore */ } };

/** Note that a feature was used (names from the fixed lists below, never user text). */
export function noteFeature(name: string) {
  if (!/^[a-z0-9][a-z0-9.+-]{0,31}$/.test(name)) return;
  const u = read();
  if (!u.features.includes(name)) { u.features.push(name); write(u); }
}

/** Dialogs and buttons whose use is counted, by element id. */
export const DIALOG_FEATURES: Record<string, string> = {
  dlgAwards: 'awards', dlgCqAct: 'cq-activators', dlgNear: 'near-me', dlgPota: 'activation-files', dlgTiles: 'tiles-send',
  dlgSpot: 'self-spot', dlgSettings: 'settings', dlgHunt: 'hunting', dlgCols: 'log-columns',
};
export const BUTTON_FEATURES: Record<string, string> = {
  btnAct: 'activate', btnFt8: 'digital', btnCwToggle: 'cw-keyboard', btnVkToggle: 'voice-keyer', btnCal: 'calendar',
  btnWf: 'waterfall', btnSats: 'satellites', btnLogbook: 'logbook', btnMap: 'map', btnBandMap: 'band-map',
  btnField: 'field-mode', btnHeard: 'who-hears-me', btnLogStats: 'statistics', btnCwPractice: 'cw-practice',
  btnRigPanel: 'rig-panel', btnActSum: 'activation-summary', btnQrt: 'qrt', btnP2p: 'p2p', btnRespot: 'respot',
  btnSpotMe: 'self-spot', btnNearMe: 'near-me', btnExportCab: 'cabrillo', btnSelCabrillo: 'cabrillo', btnPullBooks: 'logbook-download',
  btnPotaUpload: 'upload', btnPotaTiles: 'tiles-send', btnPotaParc: 'parc-upload',
  btnMapHere: 'offline-map', plOffline: 'offline-map', tpOffline: 'offline-map',
};

let hooked = false;
/** Count the listed dialogs and buttons as they're used. */
export function hookUsage() {
  if (hooked || typeof document === 'undefined') return;
  hooked = true;
  const show = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { const f = DIALOG_FEATURES[this.id]; if (f) noteFeature(f); return show.call(this); };
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button[id]');
    const f = b && BUTTON_FEATURES[b.id];
    if (f) noteFeature(f);
  }, true);
}

const MODES = ['ssb', 'cw', 'ft8', 'ft4', 'fm', 'am', 'rtty', 'psk', 'olivia', 'hell', 'js8', 'wspr', 'digital'];
const modeOf = (q: Qso) => {
  const m = (q.submode && /^(FT4|PSK|JS8)/i.test(q.submode) ? q.submode : q.mode).toLowerCase();
  if (m === 'usb' || m === 'lsb') return 'ssb';
  if (m.startsWith('psk')) return 'psk';
  if (m.startsWith('olivia')) return 'olivia';
  if (m.startsWith('hell')) return 'hell';
  return MODES.includes(m) ? m : 'digital';
};
/**
 * Count a QSO logged on this device (not ones synced from another device or imported: those are counted where they
 * were logged). Only the mode and a number go in the report.
 */
export function noteQso(q: Qso) {
  const u = read();
  const m = modeOf(q);
  u.modeQsos = { ...(u.modeQsos ?? {}), [m]: Math.min(100_000, (u.modeQsos?.[m] ?? 0) + 1) };
  write(u);
}
const bracket = (n: number) => (n === 0 ? '0' : n < 10 ? '1-9' : n < 50 ? '10-49' : '50+');

export function platformName(platform: string, ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  if (platform === 'android') return 'android';
  if (platform === 'electron') return /Mac/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'linux';
  return 'web';
}
export function formOf(platform: string, w = typeof screen === 'undefined' ? 1200 : Math.min(screen.width, screen.height)): string {
  return platform !== 'android' ? 'desktop' : w < 600 ? 'phone' : 'tablet';
}

/** Which services are set up: yes/no only, never the keys. */
export function setupOf(s: Settings): string[] {
  const u = s.uploads, sp = s.spotting, out: string[] = [];
  if (s.sync?.on) out.push('sync');
  if (u.qrzKey) out.push('qrz');
  if (u.clublogApi) out.push('clublog');
  if (u.wrlKey) out.push('wrl');
  if (u.eqslPassword) out.push('eqsl');
  if (u.lotwLocation || u.lotwUser) out.push('lotw');
  if (u.tilesKey || sp.tilesPin) out.push('tiles');
  if (sp.spotholeKey) out.push('spothole');
  if (sp.hotaKey) out.push('hota');
  if (sp.parcKey) out.push('parc');
  if (sp.spottedHamOn && sp.spottedHamKey) out.push('spottedham');
  if (sp.clusterOn) out.push('dx-cluster');
  if (s.psk?.upload) out.push('psk-reporter');
  if (s.udp?.enabled) out.push('udp-log');
  if (s.companion?.enabled) out.push('wsjtx-companion');
  if (s.lookup?.primary) out.push(`lookup-${s.lookup.primary.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
  return out.sort();
}

/** The report, exactly as it is sent. */
export function report(s: Settings & { stats?: UsageSettings }, qsos: Qso[], platform: string, version: string) {
  const used = read();
  const recent = qsos.filter((q) => Date.parse(q.timeOn) >= used.since);
  return {
    v: 1, id: s.stats?.id ?? '', app: version, platform: platformName(platform), form: formOf(platform), rig: s.rig,
    features: [...used.features].sort(), modes: [...new Set(recent.map(modeOf))].sort(), setup: setupOf(s), qsos: bracket(recent.length),
    qsoModes: { ...(used.modeQsos ?? {}) },
  };
}

export const statsAvailable = () => !!STATS_URL;
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));

/** Send today's report if reporting is on and it hasn't gone yet today. Returns true when one was sent. */
export async function sendIfDue(s: Settings & { stats?: UsageSettings }, qsos: Qso[], platform: string, version: string,
  post: (url: string, body: unknown) => Promise<{ status: number }>, save: () => void, now = Date.now(), url = STATS_URL): Promise<boolean> {
  const st = s.stats;
  if (!url || !st?.on || !st.id) return false;
  const today = new Date(now).toISOString().slice(0, 10);
  if (st.lastDay === today) return false;
  try {
    const r = await post(`${url.replace(/\/$/, '')}/v1/ping`, report(s, qsos, platform, version));
    if (r.status < 200 || r.status >= 300) return false;
  } catch { return false; }
  st.lastDay = today;
  write({ features: [], since: now });
  save();
  return true;
}
