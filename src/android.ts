// The phone side of DitDahDeck on Android: notifications, the keep-running service, the share sheet, vibration,
// battery, speech, phone-call / screen-off / background events, launch actions and the home-screen widget.
// Every function is a quiet no-op (or a web fallback) off Android.
import { capPlugin, platform } from './platform';
import type { SerialSettings, Transport } from './radio/types';

export const isAndroid = () => platform === 'android';
const dev = () => capPlugin('RigDevice');
const b64 = (u: Uint8Array) => { let s = ''; u.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ---------- notifications ----------
let notifyOk: boolean | null = null;
/** Ask (once, when asked to) for permission to show notifications (Android 13+). */
export async function notificationsAllowed(ask = false): Promise<boolean> {
  if (!isAndroid()) return false;
  if (notifyOk && !ask) return true;
  try { notifyOk = ((await dev().notifyPermission({ ask })) as { granted: boolean }).granted; } catch { notifyOk = false; }
  return notifyOk;
}
export async function notify(title: string, text: string, open = 'spots', id?: number) {
  if (!isAndroid() || !(await notificationsAllowed())) return;
  try { await dev().notify({ title, text, open, id }); } catch { /* notifications off */ }
}

// ---------- keep running ----------
let serviceOn = false;
let lastNote = '';
export async function keepRunning(on: boolean, title = 'DitDahDeck', text = '', mic = false) {
  if (!isAndroid()) return;
  try {
    if (on && !serviceOn) { await dev().startService({ title, text, mic }); serviceOn = true; lastNote = title + text; }
    else if (on && title + text !== lastNote) { await dev().updateService({ title, text }); lastNote = title + text; }
    else if (!on && serviceOn) { await dev().stopService(); serviceOn = false; lastNote = ''; }
  } catch { /* refused: carries on without it */ }
}
export const keepingRunning = () => serviceOn;

// ---------- share sheet (saving files on the phone) ----------
/** Save or send files with Android's share sheet (Files, Drive, email…). Returns false off Android. */
export async function shareFiles(files: { name: string; text: string }[], title?: string): Promise<boolean> {
  if (!isAndroid()) return false;
  await dev().share({ files, title: title ?? (files.length === 1 ? files[0].name : `${files.length} files`), mime: 'text/plain' });
  return true;
}

/** Save or send one binary file (base64: a WAV recording, say) through the share sheet. */
export async function shareBinary(name: string, base64: string, mime: string): Promise<boolean> {
  if (!isAndroid()) return false;
  await dev().share({ files: [{ name, base64 }], title: name, mime });
  return true;
}
/** Save or send one picture (a PNG, as base64) through the share sheet. */
export async function shareImage(name: string, base64: string): Promise<boolean> {
  if (!isAndroid()) return false;
  await dev().share({ files: [{ name, base64 }], title: name, mime: 'image/png' });
  return true;
}

// ---------- vibration ----------
export function vibrate(pattern: number | number[] = 40) {
  if (isAndroid()) { void dev().vibrate(Array.isArray(pattern) ? { pattern } : { ms: pattern }).catch(() => undefined); return; }
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

// ---------- battery ----------
export interface BatteryInfo { level: number; charging: boolean; tempC?: number }
export async function battery(): Promise<BatteryInfo | null> {
  if (isAndroid()) { try { const b = (await dev().battery()) as BatteryInfo; return b.level >= 0 ? b : null; } catch { return null; } }
  const nb = (navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery;
  if (!nb) return null;
  try { const b = await nb.call(navigator); return { level: Math.round(b.level * 100), charging: b.charging }; } catch { return null; }
}

// ---------- speech ----------
/** Listen for a phrase; resolves with the recognizer's guesses (best first). */
export async function listen(): Promise<string[]> {
  if (!isAndroid()) throw new Error('Speaking calls in needs the Android app');
  const r = (await dev().listen({})) as { text: string; alternatives?: string[] };
  return r.alternatives?.length ? r.alternatives : [r.text];
}

// ---------- widget ----------
let lastWidget = '';
export function setWidget(title: string, line: string, line2 = '') {
  if (!isAndroid() || lastWidget === title + line + line2) return;
  lastWidget = title + line + line2;
  void dev().setWidget({ title, line, line2 }).catch(() => undefined);
}

// ---------- battery optimization ----------
/** True when Android lets DitDahDeck run in the background without battery optimization (always true off Android). */
export async function batteryExempt(): Promise<boolean> {
  if (!isAndroid()) return true;
  try { return !!((await dev().batteryExempt()) as { exempt: boolean }).exempt; } catch { return true; }
}
/** Shows Android's own "Let DitDahDeck always run in the background?" question. */
export async function askBatteryExempt() { if (isAndroid()) { try { await dev().askBatteryExempt(); } catch { /* older app */ } } }

// ---------- hardware buttons ----------
export type VolumeKeys = 'off' | 'tune' | 'ptt';
/** Tell the app what the volume keys and a headset button should do. */
export async function setKeys(volume: VolumeKeys, headset: boolean) {
  if (!isAndroid()) return;
  try { await dev().setKeys({ volume, headset }); } catch { /* older app */ }
}
/** A hardware button: 'volup' | 'voldown' (down repeats while held in tune mode) | 'headset'. */
export const onKey = (cb: (key: string, down: boolean) => void) => on<{ key: string; down: boolean }>('key', (v) => cb(v.key, v.down));

// ---------- backups kept in app storage (Android's Google backup copies them) ----------
export async function appBackupWrite(files: { name: string; text: string }[], keep: number): Promise<{ dir: string; count: number }> {
  return (await dev().backupWrite({ files, keep })) as { dir: string; count: number };
}
export async function appBackupLatest(): Promise<{ stamp: string; files: { name: string; text: string }[] } | null> {
  if (!isAndroid()) return null;
  try {
    const r = (await dev().backupLatest()) as { stamp?: string; files?: { name: string; text: string }[] };
    return r.stamp && r.files?.length ? { stamp: r.stamp, files: r.files } : null;
  } catch { return null; }
}

// ---------- links and system colors ----------
/** Open a web page in the phone's browser (the app's own WebView would replace DitDahDeck). */
export async function openUrl(url: string) {
  if (isAndroid()) { try { await dev().openUrl({ url }); return; } catch { /* fall through */ } }
  window.open(url, '_blank', 'noopener');
}
/**
 * The offline US callsign database built on the phone (RigFccPlugin.java, like electron/fcc.cjs on the desktop):
 * downloads the FCC file, builds it, and returns the gzipped "CALL|Name|City|ST|ZIP" lines.
 */
export async function buildFccAndroid(onProgress: (msg: string) => void): Promise<Uint8Array> {
  const p = capPlugin('RigFcc');
  if (!p) throw new Error('RigFcc is not implemented in this version');
  const sub = await subscribe(p, 'progress', (ev: { msg: string }) => onProgress(ev.msg));
  try {
    const { bytes } = (await p.build()) as { count: number; bytes: number };
    const out = new Uint8Array(bytes);
    const step = 4 << 20;
    for (let off = 0; off < bytes; off += step) {
      const { data } = (await p.read({ offset: off, length: step })) as { data: string };
      out.set(unb64(data), off);
    }
    return out;
  } finally {
    void sub?.remove();
    void p.done().catch(() => undefined);
  }
}
/**
 * Subscribe to a plugin event. Depending on the Capacitor build, addListener returns a Promise of the handle or the
 * handle itself (which has no .catch), so await it inside try instead of chaining .catch. Never throws.
 */
export async function subscribe<T>(p: { addListener(ev: string, cb: (v: T) => void): unknown }, ev: string, cb: (v: T) => void): Promise<Off | null> {
  try { return ((await p.addListener(ev, cb)) as Off | undefined) ?? null; } catch { return null; }
}
/** Which app installed DitDahDeck ("com.android.vending" is Google Play); "" off Android or if it can't tell. */
export async function installSource(): Promise<string> {
  if (!isAndroid()) return '';
  try { return ((await dev().installSource()) as { installer?: string }).installer ?? ''; } catch { return ''; }
}
/** Opens a Play Store listing in the Play Store app, or on the web if there's no Play Store app. */
export async function openPlay(appUrl: string, webUrl: string) {
  if (isAndroid()) { try { await dev().openUrl({ url: appUrl }); return; } catch { /* no Play Store app */ } }
  await openUrl(webUrl);
}
export interface SystemColors { accent?: string; accent2?: string; accentAlt?: string; tertiary?: string; bg?: string; panel?: string; line?: string; text?: string; dim?: string }
/** Status and navigation bar icons to suit the theme: dark icons on a light theme, light ones on a dark theme. */
let barsLight: boolean | null = null;
export function setSystemBars(light: boolean) {
  if (!isAndroid() || barsLight === light) return;
  barsLight = light;
  void (async () => { try { await dev().setBars({ light }); } catch { /* an older app */ } })();
}
/** Is a CSS colour light (its luminance over half)? */
export function isLightColor(css: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(css.trim()) ?? /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(css.trim());
  let r = 0, g = 0, b = 0;
  if (m && m.length === 2) { const n = parseInt(m[1], 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; }
  else if (m) { r = parseInt(m[1] + m[1], 16); g = parseInt(m[2] + m[2], 16); b = parseInt(m[3] + m[3], 16); }
  else { const rgb = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(css); if (!rgb) return false; [r, g, b] = [+rgb[1], +rgb[2], +rgb[3]]; }
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
}
/** Android 12+ wallpaper colors ("Material You"); empty elsewhere. */
export async function systemColors(): Promise<SystemColors> {
  if (!isAndroid()) return {};
  try { return (await dev().systemColors()) as SystemColors; } catch { return {}; }
}

// ---------- events ----------
type Off = { remove(): void };
async function on<T>(ev: string, cb: (v: T) => void): Promise<Off | null> {
  if (!isAndroid()) return null;
  return subscribe(dev(), ev, cb);
}
/** A call ringing or in progress ('ringing' | 'call' | 'idle'). */
export const onPhone = (cb: (state: string) => void) => on<{ state: string }>('phone', (v) => cb(v.state));
/** The screen turned off or on. */
export const onScreen = (cb: (screenOn: boolean) => void) => on<{ on: boolean }>('screen', (v) => cb(v.on));
/** The app went to the background ('pause' / 'stop') or came back ('resume'). */
export const onLifecycle = (cb: (state: string) => void) => on<{ state: string }>('lifecycle', (v) => cb(v.state));
/** A button on the keep-running notification ('spotme' | 'stop'). */
export const onServiceAction = (cb: (action: string) => void) => on<{ action: string }>('action', (v) => cb(v.action));
export interface LaunchAction { action?: string; name?: string; text?: string }
/** Shortcuts, notification taps and opened/shared files; includes one that came before the page was ready. */
export async function onLaunch(cb: (a: LaunchAction) => void) {
  if (!isAndroid()) return;
  await on<LaunchAction>('launch', cb);
  try { const p = (await dev().takeLaunch()) as LaunchAction; if (p.action) cb(p); } catch { /* older app */ }
}

// ---------- Bluetooth serial (classic SPP adapters) ----------
export interface BtDevice { name: string; address: string }
export async function listBluetooth(): Promise<BtDevice[]> {
  return ((await capPlugin('RigBt').list()) as { devices: BtDevice[] }).devices;
}
export class BluetoothTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label: string;
  private subs: Off[] = [];
  constructor(readonly device: BtDevice, _settings?: SerialSettings) { this.label = `${device.name} (Bluetooth)`; }
  async open() {
    const p = capPlugin('RigBt');
    this.subs.push(await p.addListener('data', (ev: { data: string }) => this.onData?.(unb64(ev.data))));
    this.subs.push(await p.addListener('closed', () => this.onClose?.()));
    await p.open({ address: this.device.address });
  }
  async write(data: Uint8Array) { await capPlugin('RigBt').write({ data: b64(data) }); }
  async close() {
    try { await capPlugin('RigBt').close(); } catch { /* already closed */ }
    this.subs.forEach((s) => s.remove());
    this.subs = [];
  }
}
