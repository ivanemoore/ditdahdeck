// Platform layer: the same UI runs as a web page, inside Electron (Mac) or Capacitor (Android).
// Native shells add what browsers can't do: UDP packets, CORS-free HTTP and (Android) USB serial.
import type { SerialSettings, Transport } from './radio/types';
import type { KeyLine, KeyPort } from './cwkey';
import { WebSerialTransport, webSerialSupported } from './transport/webserial';
export { WebSerialTransport };

export type PlatformKind = 'electron' | 'android' | 'web';

interface ElectronBridge {
  udpSend(host: string, port: number, data: Uint8Array): Promise<void>;
  httpGet(url: string): Promise<string>;
  httpPost(url: string, body: string, headers: Record<string, string>): Promise<{ status: number; text: string }>;
  httpRequest(method: string, url: string, headers: Record<string, string>, body?: string): Promise<{ status: number; text: string; date?: string }>;
  onSerialPortList(cb: (ports: { portId: string; portName: string; displayName?: string; vendorId?: string; productId?: string }[]) => void): void;
  chooseSerialPort(portId: string): void;
  tqslSign?(adif: string, opts: { location: string; path: string; call?: string; interactive?: boolean }): Promise<{ code: number; out: string; found: boolean }>;
  clusterTelnet?(host: string, port: number, login: string, lines: string[]): Promise<string>;
  tcpOpen?(host: string, port: number): Promise<number>;
  tcpWrite?(id: number, data: Uint8Array): Promise<void>;
  tcpClose?(id: number): Promise<void>;
  onTcp?(onData: (id: number, data: Uint8Array) => void, onClosed: (id: number) => void): void;
  tqslLocations?(): Promise<{ found: boolean; dir: string; locations: { name: string; call: string; grid: string }[] }>;
  udpListen?(ports: number[]): Promise<{ listening: number[]; errors: string[] }>;
  onUdpPacket?(cb: (port: number, data: Uint8Array, from: string) => void): void;
  buildFcc?(): Promise<{ gz: Uint8Array; count: number }>;
  onFccProgress?(cb: (msg: string) => void): void;
  backupDefaultDir?(): Promise<string>;
  backupChooseDir?(current: string): Promise<string>;
  backupWrite?(dir: string, files: { name: string; text: string }[], keep: number): Promise<{ dir: string; written: string[] }>;
  openFolder?(dir: string): Promise<string>;
  saveTextAs?(name: string, text: string): Promise<string>;
  /** Transmit watchdog (electron/main.cjs): a heartbeat while transmitting, and whether the page was restarted by it. */
  txBeat?(on: boolean): void;
  txResetTaken?(): Promise<{ at: string; silentMs: number } | null>;
  saveFilesTo?(files: { name: string; text: string }[]): Promise<{ dir: string; written: string[] }>;
  onUnkey?(cb: (why: string) => void | Promise<void>): void;
  powerBlock?(on: boolean): void;
  pageReady?(): void;
  onOpenFile?(cb: (f: { name: string; text: string }) => void): void;
  onMenu?(cb: (action: string) => void): void;
  /** The shortcuts you changed, for the menu bar (action → keys as in desktop.ts SHORTCUTS). */
  setMenuKeys?(m: Record<string, string>): void;
  httpGetBytes?(url: string): Promise<ArrayBuffer | Uint8Array>;
  badge?(text: string): void;
  attention?(): void;
  notify?(o: { title: string; body: string; actions?: string[]; tag?: string }): void;
  onNotifyAction?(cb: (tag: string, action: number) => void): void;
  tray?(st: { on: boolean; title?: string; line?: string; activating?: string; connected?: boolean; canSpot?: boolean }): void;
  macChecks?(): Promise<{ tqsl: string; ports: string[]; denied?: string[]; distro?: string; platform: string; arch: string; os: string; version: string; electron: string }>;
  lastCrash?(): Promise<{ at: string; reason: string; exitCode: number; version: string } | null>;
  openPath?(which: 'crashes' | 'data'): Promise<string>;
  googleToken?(interactive: boolean, clientId: string, clientSecret: string, scope: string): Promise<{ token: string; email: string }>;
  googleSignOut?(): Promise<void>;
  version: string;
}

declare global {
  interface Window {
    ditdahdeckNative?: ElectronBridge;
    Capacitor?: { isNativePlatform(): boolean; getPlatform(): string; Plugins: Record<string, any> };
  }
}

export const platform: PlatformKind =
  typeof window !== 'undefined' && window.ditdahdeckNative ? 'electron'
    : typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform() === 'android' ? 'android'
      : 'web';

export const capPlugin = (name: string) => window.Capacitor?.Plugins?.[name];

export const b64 = (data: Uint8Array) => {
  let s = '';
  for (const b of data) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const canSendUdp = () => platform !== 'web';
export const USER_AGENT = 'DitDahDeck/0.4 (ham radio rig control; https://github.com/)';

/** Any HTTP request; resolves to status + body text, throws only on network failure. Native shells skip CORS. */
export async function httpRequest(method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; text: string }> {
  if (platform === 'electron') return window.ditdahdeckNative!.httpRequest(method, url, headers, body);
  if (platform === 'android') {
    const res = await capPlugin('CapacitorHttp').request({ method, url, headers: { ...headers, 'User-Agent': USER_AGENT }, data: body, responseType: 'text' });
    return { status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
  }
  const r = await fetch(url, { method, headers, body });
  return { status: r.status, text: await r.text() };
}

/**
 * The Date header of a GET to this URL (for the clock check), or null where it can't be read: a browser hides it from
 * pages on other sites, so only the Mac/Windows/Linux and Android apps can check.
 */
export async function httpDate(url: string): Promise<string | null> {
  if (platform === 'electron') return (await window.ditdahdeckNative!.httpRequest('GET', url, { 'Cache-Control': 'no-cache' })).date ?? null;
  if (platform === 'android') {
    const res = await capPlugin('CapacitorHttp').request({ method: 'GET', url, headers: { 'User-Agent': USER_AGENT, 'Cache-Control': 'no-cache' }, responseType: 'text' });
    const h = (res.headers ?? {}) as Record<string, string>;
    return Object.entries(h).find(([k]) => k.toLowerCase() === 'date')?.[1] ?? null;
  }
  return null;
}

/** POST JSON. Resolves to status + body text; throws only on network failure. */
export async function httpPostJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; text: string }> {
  const h = { 'Content-Type': 'application/json', Accept: 'application/json', ...headers };
  const json = JSON.stringify(body);
  if (platform === 'electron') return window.ditdahdeckNative!.httpPost(url, json, h);
  if (platform === 'android') {
    const res = await capPlugin('CapacitorHttp').post({ url, headers: { ...h, 'User-Agent': USER_AGENT }, data: body });
    return { status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
  }
  const r = await fetch(url, { method: 'POST', headers: h, body: json });
  return { status: r.status, text: await r.text() };
}

export async function udpSend(host: string, port: number, data: Uint8Array): Promise<void> {
  if (platform === 'electron') return window.ditdahdeckNative!.udpSend(host, port, data);
  if (platform === 'android') { await capPlugin('RigUdp').send({ host, port, data: b64(data) }); return; }
  throw new Error('UDP needs the DitDahDeck app (Mac or Android); a browser cannot send UDP.');
}

/** GET JSON without CORS restrictions when running natively. */
export async function httpGetJson(url: string): Promise<unknown> {
  if (platform === 'electron') return JSON.parse(await window.ditdahdeckNative!.httpGet(url));
  if (platform === 'android') {
    const http = capPlugin('CapacitorHttp');
    const res = await http.get({ url, headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** GET a binary file (no CORS limits in the apps). */
export async function httpGetBytes(url: string): Promise<Uint8Array> {
  if (platform === 'electron') {
    const nat = window.ditdahdeckNative!;
    if (!nat.httpGetBytes) throw new Error('This version of the desktop app can\'t download files: update it');
    return new Uint8Array(await nat.httpGetBytes(url));
  }
  if (platform === 'android') {
    const http = capPlugin('CapacitorHttp');
    const res = await http.get({ url, headers: { 'User-Agent': USER_AGENT }, responseType: 'arraybuffer' });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? unb64(res.data) : new Uint8Array(res.data as ArrayBuffer);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** GET text (no CORS limits in the apps). */
export async function httpGetText(url: string): Promise<string> {
  if (platform === 'electron') return window.ditdahdeckNative!.httpGet(url);
  if (platform === 'android') {
    const http = capPlugin('CapacitorHttp');
    const res = await http.get({ url, headers: { 'User-Agent': USER_AGENT }, responseType: 'text' });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

export const serialSupported = () => platform === 'android' || webSerialSupported();

/** Let the user choose a radio port and return a transport for it. */
export async function pickSerial(settings: SerialSettings): Promise<Transport> {
  if (platform === 'android') return AndroidUsbTransport.pick(settings);
  return WebSerialTransport.pick(settings);
}

// ---------- Android native USB serial (usb-serial-for-android via the RigSerial plugin) ----------
export interface UsbDeviceInfo { deviceId: number; port: number; vendorId: number; productId: number; name: string; driver: string }

/** UI hook: main.ts installs a picker so the user can choose among USB serial ports. */
export let chooseUsbDevice: (devices: UsbDeviceInfo[]) => Promise<UsbDeviceInfo | null> =
  async (d) => d[0] ?? null;
export const setUsbChooser = (fn: typeof chooseUsbDevice) => { chooseUsbDevice = fn; };

export const usbKey = (d: UsbDeviceInfo) => `${d.vendorId}:${d.productId}:${d.port}`;
export const usbLabel = (d: UsbDeviceInfo) => `${d.name} — port ${d.port + 1}`;
/** USB serial ports the phone can see right now. */
export async function listUsbSerial(): Promise<UsbDeviceInfo[]> {
  const plugin = capPlugin('RigSerial');
  return ((await plugin.list()) as { devices: UsbDeviceInfo[] }).devices;
}

/** Where Android USB diagnostics go (the CAT traffic log). */
let usbLog: ((dir: 'info' | 'err', text: string) => void) | null = null;
let usbHooked = false;
export async function watchAndroidUsb(log: (dir: 'info' | 'err', text: string) => void) {
  usbLog = log;
  if (usbHooked) return;
  usbHooked = true;
  try { await capPlugin('RigSerial').addListener('usb', (ev: { event: string; name?: string }) => usbLog?.(ev.event === 'detached' ? 'err' : 'info', `USB device ${ev.event}: ${ev.name ?? '?'}`)); } catch { /* not Android */ }
}

/** The USB serial port the Android app has open belongs to one transport at a time (the plugin has one CAT port). */
let activeUsb: AndroidUsbTransport | null = null;
export class AndroidUsbTransport implements Transport {
  /** Opened the remembered port without asking. */
  autoPicked = false;
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label: string;
  private listeners: { remove(): void }[] = [];
  constructor(readonly dev: UsbDeviceInfo, private settings: SerialSettings) {
    this.label = `${dev.name} (${dev.driver} port ${dev.port})`;
  }

  static async pick(settings: SerialSettings): Promise<AndroidUsbTransport> {
    const plugin = capPlugin('RigSerial');
    const { devices } = (await plugin.list()) as { devices: UsbDeviceInfo[] };
    if (!devices.length) throw new Error('No USB serial device found. Check the OTG cable and that the radio is on.');
    const preferred = settings.usbVendorIds?.length
      ? [...devices.filter((d) => settings.usbVendorIds!.includes(d.vendorId)), ...devices.filter((d) => !settings.usbVendorIds!.includes(d.vendorId))]
      : devices;
    const remembered = settings.portKey ? devices.find((d) => usbKey(d) === settings.portKey) : undefined;
    const dev = remembered ?? (preferred.length === 1 && !settings.portKey ? preferred[0] : await chooseUsbDevice(preferred));
    if (!dev) { const e = new Error('cancelled'); e.name = 'NotFoundError'; throw e; }
    const t = new AndroidUsbTransport(dev, settings);
    t.autoPicked = !!remembered;
    return t;
  }

  /** Find the same radio again after the USB connection dropped (its device id changes when it re-attaches). */
  static async reopen(prev: UsbDeviceInfo, settings: SerialSettings): Promise<AndroidUsbTransport | null> {
    const { devices } = (await capPlugin('RigSerial').list()) as { devices: UsbDeviceInfo[] };
    const same = devices.find((d) => d.vendorId === prev.vendorId && d.productId === prev.productId && d.port === prev.port);
    return same ? new AndroidUsbTransport(same, settings) : null;
  }

  async open() {
    const plugin = capPlugin('RigSerial');
    // An earlier connection (dropped, or a reconnect attempt that got no answer) stops hearing the port: otherwise every
    // reply reaches every old radio, and the old ones report "disconnected" over and over.
    if (activeUsb && activeUsb !== this) activeUsb.dropListeners();
    activeUsb = this;
    this.listeners.push(await plugin.addListener('data', (ev: { data: string }) => { if (activeUsb === this) this.onData?.(unb64(ev.data)); }));
    this.listeners.push(await plugin.addListener('closed', (ev: { reason?: string }) => {
      if (activeUsb !== this) return;
      usbLog?.('err', `USB serial read stopped: ${ev?.reason ?? 'no reason given'}`);
      activeUsb = null;
      this.dropListeners();
      this.onClose?.();
    }));
    try {
      await plugin.open({
        deviceId: this.dev.deviceId, port: this.dev.port,
        baudRate: this.settings.baudRate, stopBits: this.settings.stopBits,
      });
    } catch (e) {
      this.dropListeners();
      if (activeUsb === this) activeUsb = null;
      throw e;
    }
    // DTR and RTS off unless the radio needs one on ((tr)uSDX: DTR) or Settings says so (some radios key on them).
    try { await plugin.setSignals({ dtr: !!this.settings.dtr, rts: !!this.settings.rts }); } catch { /* older app */ }
  }
  async write(data: Uint8Array) { await capPlugin('RigSerial').write({ data: b64(data) }); }
  /** Switch one of the port's lines (PTT or CW keying on the CAT port). */
  async setLine(line: KeyLine, on: boolean) { await capPlugin('RigSerial').setSignals(line === 'dtr' ? { dtr: on } : { rts: on }); }
  async close() {
    this.dropListeners();
    // Only close the port if it's still ours: an old connection closing late mustn't close the new one.
    if (activeUsb !== this) return;
    activeUsb = null;
    try { await capPlugin('RigSerial').close(); } catch { /* ignore */ }
  }
  private dropListeners() {
    this.listeners.forEach((l) => { try { l.remove(); } catch { /* gone */ } });
    this.listeners = [];
  }
}

/** Sign and upload an ADIF file to LoTW with the TQSL program installed on this computer (Mac/Windows/Linux app only). */
export async function tqslSign(adif: string, opts: { location: string; path: string; call?: string; interactive?: boolean }) {
  if (platform !== 'electron' || !window.ditdahdeckNative?.tqslSign) throw new Error('Signing for LoTW needs TQSL, which runs on a computer. Use "Export for LoTW" on this device.');
  return window.ditdahdeckNative.tqslSign(adif, opts);
}

/** Receive UDP datagrams on local ports (companion apps). Calls `cb` for each packet. */
let udpCb: ((port: number, data: Uint8Array, from: string) => void) | null = null;
let udpHooked = false;
export async function udpListen(ports: number[], cb: (port: number, data: Uint8Array, from: string) => void): Promise<{ listening: number[]; errors: string[] }> {
  udpCb = cb;
  if (platform === 'electron' && window.ditdahdeckNative?.udpListen) {
    if (!udpHooked) { window.ditdahdeckNative.onUdpPacket?.((p, d, f) => udpCb?.(p, d, f)); udpHooked = true; }
    return window.ditdahdeckNative.udpListen(ports);
  }
  if (platform === 'android') {
    const plugin = capPlugin('RigUdp');
    if (!plugin?.listen) return { listening: [], errors: ['This Android build can\'t receive UDP yet'] };
    if (!udpHooked) { await plugin.addListener('packet', (ev: { port: number; data: string; from: string }) => udpCb?.(ev.port, unb64(ev.data), ev.from)); udpHooked = true; }
    return plugin.listen({ ports });
  }
  return { listening: [], errors: ['Receiving UDP needs the DitDahDeck app'] };
}

export async function tqslLocations() {
  if (platform !== 'electron' || !window.ditdahdeckNative?.tqslLocations) return { found: false, dir: '', locations: [] };
  return window.ditdahdeckNative.tqslLocations();
}

// ---------- A second serial port whose DTR/RTS key CW or PTT (one port can do both: CW on DTR, PTT on RTS) ----------
const webPortUsers = new Map<SerialPort, number>();
export class WebSerialKeyPort implements KeyPort {
  label = 'keying port';
  constructor(private port: SerialPort, private line: KeyLine, label?: string) { if (label) this.label = label; }
  async open() {
    const users = webPortUsers.get(this.port) ?? 0;
    if (!users) {
      try { await this.port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none' }); }
      catch (e) { if (!/already open/i.test((e as Error).message)) throw e; }
      // The Mac raises both DTR and RTS when a port opens. On the FT-710's Standard COM port the other line is often
      // set up as PTT, which would leave the radio transmitting, so both are dropped first.
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
    }
    webPortUsers.set(this.port, users + 1);
  }
  /** Only this port's line changes: the other may be keying something else. */
  async set(on: boolean) { await this.port.setSignals(this.line === 'dtr' ? { dataTerminalReady: on } : { requestToSend: on }); }
  async close() {
    const users = (webPortUsers.get(this.port) ?? 1) - 1;
    try { await this.set(false); } catch { /* gone */ }
    if (users > 0) { webPortUsers.set(this.port, users); return; }
    webPortUsers.delete(this.port);
    try { await this.port.setSignals({ dataTerminalReady: false, requestToSend: false }); } catch { /* gone */ }
    try { await this.port.close(); } catch { /* gone */ }
  }
}
/** Android has one extra port at a time (the RigSerial plugin's "key" port), shared by CW keying and PTT. */
let androidKeyPort: { deviceId: number; port: number; users: number } | null = null;
export class AndroidKeyPort implements KeyPort {
  label: string;
  constructor(private dev: UsbDeviceInfo, private line: KeyLine) { this.label = usbLabel(dev); }
  async open() {
    const k = androidKeyPort;
    if (k && k.deviceId === this.dev.deviceId && k.port === this.dev.port) { k.users++; return; }
    if (k) throw new Error('On Android, CW keying and PTT can only use one extra port: pick the same port for both, or use CAT for one of them');
    await capPlugin('RigSerial').openKey({ deviceId: this.dev.deviceId, port: this.dev.port });
    androidKeyPort = { deviceId: this.dev.deviceId, port: this.dev.port, users: 1 };
  }
  async set(on: boolean) { await capPlugin('RigSerial').setKey(this.line === 'dtr' ? { dtr: on } : { rts: on }); }
  async close() {
    try { await this.set(false); } catch { /* gone */ }
    if (androidKeyPort && --androidKeyPort.users > 0) return;
    androidKeyPort = null;
    try { await capPlugin('RigSerial').closeKey(); } catch { /* ignore */ }
  }
}

/** Log in to a DX cluster (telnet) with a callsign, send command lines, and return the text that came back. */
export async function clusterTelnet(host: string, port: number, login: string, lines: string[]): Promise<string> {
  if (platform === 'electron' && window.ditdahdeckNative?.clusterTelnet) return window.ditdahdeckNative.clusterTelnet(host, port, login, lines);
  if (platform === 'android') return ((await capPlugin('RigUdp').telnet({ host, port, login, lines })) as { text: string }).text;
  throw new Error('DX cluster spotting needs the desktop or Android app');
}
export const canTelnet = () => platform === 'electron' || platform === 'android';

// ---------------------------------------------------------------------------------------------------------------
// TCP connections (rigctld, FLRig, fldigi): the desktop and Android apps only. Not limited to HTTPS, since these are
// services on this computer or the local network.
// ---------------------------------------------------------------------------------------------------------------
const tcpHandlers = new Map<number, { data: (d: Uint8Array) => void; closed: () => void }>();
let tcpHooked = false;
async function hookTcp() {
  if (tcpHooked) return;
  tcpHooked = true;
  if (platform === 'electron') window.ditdahdeckNative?.onTcp?.((id, d) => tcpHandlers.get(id)?.data(d), (id) => { const h = tcpHandlers.get(id); tcpHandlers.delete(id); h?.closed(); });
  else if (platform === 'android') {
    const p = capPlugin('RigUdp');
    await p.addListener('tcpData', (e: { id: number; data: string }) => tcpHandlers.get(e.id)?.data(unb64(e.data)));
    await p.addListener('tcpClosed', (e: { id: number }) => { const h = tcpHandlers.get(e.id); tcpHandlers.delete(e.id); h?.closed(); });
  }
}
export const canTcp = () => (platform === 'electron' && !!window.ditdahdeckNative?.tcpOpen) || (platform === 'android' && !!capPlugin('RigUdp')?.tcpOpen);

/** A TCP connection as a radio transport (bytes both ways). */
export class TcpTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  readonly label: string;
  private id = 0;
  constructor(readonly host: string, readonly port: number) { this.label = `${host}:${port}`; }
  async open() {
    if (!canTcp()) throw new Error('Network connections need the DitDahDeck app (Mac, Windows, Linux or Android)');
    await hookTcp();
    const id = platform === 'electron' ? await window.ditdahdeckNative!.tcpOpen!(this.host, this.port)
      : ((await capPlugin('RigUdp').tcpOpen({ host: this.host, port: this.port })) as { id: number }).id;
    this.id = id;
    tcpHandlers.set(id, { data: (d) => this.onData?.(d), closed: () => { if (this.id === id) { this.id = 0; this.onClose?.(); } } });
  }
  async write(data: Uint8Array) {
    if (!this.id) throw new Error('Not connected');
    if (platform === 'electron') await window.ditdahdeckNative!.tcpWrite!(this.id, data);
    else await capPlugin('RigUdp').tcpWrite({ id: this.id, data: b64(data) });
  }
  async close() {
    const id = this.id;
    this.id = 0;
    if (!id) return;
    tcpHandlers.delete(id);
    if (platform === 'electron') await window.ditdahdeckNative!.tcpClose!(id).catch(() => undefined);
    else await capPlugin('RigUdp').tcpClose({ id }).catch(() => undefined);
  }
  get open_() { return !!this.id; }
}
