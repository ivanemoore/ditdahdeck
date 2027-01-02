import { myBands } from '../region';
import { emptyState, type Radio, type RadioState, type Transport } from '../radio/types';
import { noteHubTx, reopen as reopenAudio, hubState } from '../audiohub';
import { recallRigAudio, rememberRigAudio } from '../audiorig';
import { needsRadioNotice, showRadioNotice } from './radionotice';
import { AndroidKeyPort, AndroidUsbTransport, TcpTransport, WebSerialKeyPort, WebSerialTransport, listUsbSerial, pickSerial, platform, serialSupported, setUsbChooser, usbKey, usbLabel } from '../platform';
import { isFt817Family, isIcom, isNetRig, NET_PORTS, pollMsFor, save, rigInfo, defaultPtt, lineStates, methodLine, type Settings, type RigModel } from '../settings';
import { defaultManualRig, ManualRadio } from '../radio/manual';
import { BluetoothTransport, isAndroid, listBluetooth } from '../android';
import { FlrigRadio } from '../radio/flrig';
import { FlexRadio } from '../radio/flex';
import { RigctldRadio } from '../radio/rigctld';
import { isYaesuNew, yaesuModel } from '../radio/yaesu-models';
import { SimFlexTransport } from '../transport/sim-flex';
import { Icom, icomModel } from '../radio/icom';
import { SimG90Transport } from '../transport/sim-g90';
import { G90, isXiegu, XIEGU_MODELS, type XieguModelId } from '../radio/g90';
import { SimFt817Transport } from '../transport/sim-ft817';
import { isKenwoodFamily, Kenwood, kenwoodModel } from '../radio/kenwood';
import { SimKenwoodTransport } from '../transport/sim-kenwood';
import { SimFt710Transport } from '../transport/sim-ft710';
import { SimQmxTransport } from '../transport/sim-qmx';
import { SimTrUsdxTransport } from '../transport/sim-trusdx';
import { Ft817 } from '../radio/ft817';
import { Qmx } from '../radio/qmx';
import { TrUsdx } from '../radio/trusdx';
import { Ft710 } from '../radio/ft710';
import { BANDS, bandOf } from '../bands';
import { RIG_MODES } from './markup';
import { detectRadio, type PortToProbe } from '../radio/detect';
import { guessRadioDevice, listAudioDevices } from '../ft8/engine';
import { LineKeyer, type Keyer, type KeyLine, type KeyPort } from '../cwkey';
import { ToneKeyer } from '../cwtone';
import { playToRadio } from '../txaudio';
import { webSerialSupported } from '../transport/webserial';
import { type initCwStrip } from './cwstrip';
import { type initFt8 } from '../ft8/panel';
import { type initSpotsTable } from './spotstable';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface RadioConnectDeps {
  /** Rig ▾ → Check controls (main.ts). */
  checkControls?: () => void;
  /** Transmit on/off by the PTT method in Settings (main.ts). */
  setPtt: (on: boolean, maxMs?: number) => Promise<void>;
  readonly SILABS: number;
  readonly catLines: () => { dtr: boolean; rts: boolean; };
  catTransport: Transport | null;
  readonly cwstripUi: ReturnType<typeof initCwStrip>;
  digiRestoringUntil: number;
  readonly flash: (msg: string, bad?: boolean) => void;
  readonly ft8: ReturnType<typeof initFt8>;
  readonly isCwStripShown: () => boolean;
  readonly lastPttOnAt: number;
  readonly log: (dir: string, text: string) => void;
  readonly modeForScreen: (digital: boolean) => void;
  readonly powerOk: (...a: Parameters<ReturnType<typeof initSpotsTable>['powerOk']>) => ReturnType<ReturnType<typeof initSpotsTable>['powerOk']>;
  radio: (Radio & { stopCw?: () => void }) | null;
  readonly render: (s: RadioState) => void;
  readonly setCatLine: (line: KeyLine, on: boolean) => Promise<void>;
  readonly settings: Settings;
  readonly st: RadioState;
  readonly stopCwRxAudio: () => Promise<void>;
  readonly stopRepeat: (...a: Parameters<ReturnType<typeof initCwStrip>['stopRepeat']>) => ReturnType<ReturnType<typeof initCwStrip>['stopRepeat']>;
  txTimer: ReturnType<typeof setTimeout> | null;
  readonly updateCwRx: (cwShown: boolean) => Promise<void>;
  readonly updateCwStrip: () => void;
  readonly usePttMethod: (r: Radio) => void;
  wakeLock: WakeLockSentinel | null;
}

export function initRadioConnect(D: RadioConnectDeps) {


// ======================================================================
// Connect
// ======================================================================
// ---- Unexpected disconnects (cable pulled, radio off, or RF getting into the USB) ----
let userDisconnect = false;
let lastUsbDev: { dev: import('../platform').UsbDeviceInfo; baudRate: number; stopBits: 1 | 2 } | null = null;
let reconnecting = false;
/** Mac / desktop: the radio's USB IDs, to open it again when it comes back. */
let lastSerialInfo: { usbVendorId?: number; usbProductId?: number } | null = null;
function onRadioState(s: RadioState) {
  { // What to do on the radio (UV-K5: open its FT8 screen), until the radio is ready.
    const g = document.getElementById('rigGuide');
    if (g) { const show = !!(s.connected && s.guide); g.hidden = !show; if (show) (g.querySelector('span') as HTMLElement).textContent = s.guide!; }
  }
  const dropped = D.st.connected && !s.connected && !userDisconnect;
  const changed = D.st.connected !== s.connected;
  D.render(s);
  if (changed) D.ft8.radioChanged(s.connected);
  if (dropped) void handleDrop();
}
async function handleDrop() {
  if (D.txTimer) { clearTimeout(D.txTimer); D.txTimer = null; }
  D.ft8.linkLost();
  D.stopRepeat();
  const sinceTx = Date.now() - D.lastPttOnAt;
  const duringTx = sinceTx < 5000;
  D.log('err', `Radio connection lost${duringTx ? ` ${(sinceTx / 1000).toFixed(1)} s after PTT went on` : ''}`);
  if (duringTx) {
    rfiWarnings++;
    const msg = 'The USB connection dropped right after the radio started transmitting. That is almost always RF getting into the USB cable or the phone (common with end-fed antennas). '
      + 'Try: lower power, ferrite chokes (mix 31) on the USB cable at both ends, a common-mode choke at the antenna feed, a shorter or better-shielded USB cable, and powering the phone from its battery rather than a charger. '
      + 'Use "Test TX" on the FT8 screen to check after each change. DitDahDeck un-keys the radio when it reconnects.';
    if (rfiWarnings === 1) alert(msg); else D.flash('USB dropped while transmitting again — see the CAT traffic log', true);
    D.log('err', msg);
  }
  // Release the radio's USB audio while the link is down (it shares the USB connection); it reopens afterwards.
  await D.stopCwRxAudio();
  // Mac / desktop: wait for the same USB device to come back, then reopen it.
  if (platform !== 'android' && lastSerialInfo?.usbVendorId && !reconnecting && D.settings.autoReconnect !== false) { await desktopReconnect(duringTx); return; }
  // Android: the radio usually comes straight back; reopen it and make sure it isn't left transmitting.
  if (platform !== 'android' || !lastUsbDev || reconnecting || D.settings.autoReconnect === false) { if (!duringTx) D.flash('Radio disconnected', true); return; }
  // Keeps dropping straight after reconnecting? Stop retrying instead of flickering on and off.
  dropTimes = [...dropTimes.filter((t) => Date.now() - t < 90_000), Date.now()];
  if (dropTimes.length >= 3) {
    dropTimes = [];
    const msg = 'The radio keeps disconnecting, so DitDahDeck stopped reconnecting. Unplug the USB cable, turn the radio off and on, plug it back in and press Connect. '
      + 'If it happens again, note what was running (CW decoder, waterfall, FT8) and send the CAT traffic log (Settings → Advanced).';
    D.log('err', msg);
    alert(msg);
    return;
  }
  reconnecting = true;
  for (let i = 0; i < 15 && !D.st.connected && !userDisconnect; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const t = await AndroidUsbTransport.reopen(lastUsbDev.dev, { baudRate: lastUsbDev.baudRate, stopBits: lastUsbDev.stopBits, ...D.catLines() });
      if (!t) continue;
      lastUsbDev = { ...lastUsbDev, dev: t.dev };
      if (await attach(await makeRadio(t), true)) {
        await D.radio?.setPtt(false).catch(() => undefined);
        D.flash('Radio reconnected (and un-keyed)');
        // Reopen the radio audio a little later, once the USB connection has settled.
        setTimeout(() => void D.updateCwRx(D.isCwStripShown()), 3000);
        break;
      }
    } catch { /* try again */ }
  }
  reconnecting = false;
  if (!D.st.connected) D.flash('Could not reconnect to the radio — check the cable and press Connect', true);
}
/** Desktop (Web Serial): look for the radio's USB device for a minute and open it again; un-key it straight away. */
async function desktopReconnect(duringTx: boolean) {
  const info = lastSerialInfo!;
  dropTimes = [...dropTimes.filter((t) => Date.now() - t < 90_000), Date.now()];
  if (dropTimes.length >= 3) { dropTimes = []; D.flash('The radio keeps disconnecting: check the USB cable, then press Connect', true); return; }
  reconnecting = true;
  if (!duringTx) D.flash('Radio disconnected: reconnecting when it comes back…', true);
  try {
    for (let i = 0; i < 30 && !D.st.connected && !userDisconnect; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      if (userDisconnect || D.st.connected) break;
      const ports = (await WebSerialTransport.granted().catch(() => [] as SerialPort[]))
        .filter((p) => { const x = p.getInfo(); return x.usbVendorId === info.usbVendorId && x.usbProductId === info.usbProductId; });
      // Radios with two USB serial ports (the FT-710's Enhanced and Standard) give the same IDs: try each.
      for (const port of ports) {
        try {
          // Still open from before the drop (the cable wasn't pulled): close it so it can be opened again.
          if (port.readable || port.writable) await port.close().catch(() => undefined);
          const t = new WebSerialTransport({ baudRate: D.settings.baudRate, stopBits: D.settings.stopBits, ...D.catLines() }, port);
          if (await attach(await makeRadio(t), true)) {
            await D.radio?.setPtt(false).catch(() => undefined);
            D.flash('Radio reconnected (and un-keyed)');
            setTimeout(() => void D.updateCwRx(D.isCwStripShown()), 3000);
            return;
          }
        } catch { /* not this port, or not ready yet */ }
      }
    }
    if (!D.st.connected && !userDisconnect) D.flash('Could not reconnect to the radio: check the cable and press Connect', true);
  } finally { reconnecting = false; }
}
let rfiWarnings = 0;
let dropTimes: number[] = [];

async function attach(r: Radio & { stopCw?: () => void }, quiet = false): Promise<boolean> {
  // Only one radio at a time: stop an earlier one still polling (two connects at once, e.g. plugging in during a reconnect).
  const prev = D.radio;
  if (prev && prev !== r) { D.radio = null; await prev.disconnect().catch(() => undefined); }
  const origPtt = r.setPtt.bind(r), catPttOff = () => origPtt(false); // the radio's own (CAT) PTT, before a PTT-line method wraps it
  D.usePttMethod(r);
  D.radio = r;
  // Only the current radio speaks: an old one (dropped, or a reconnect attempt that failed) can't report a "disconnect".
  r.onState = (s) => { if (D.radio === r) { noteHubTx(!!s.tx); onRadioState(s); } };
  r.onLog = (dir, text) => { if (D.radio === r || !D.radio) D.log(dir, text); };
  userDisconnect = false;
  // Opened on the Digital screen: don't record where the radio is until it has gone back to the last frequency.
  if (D.settings.ft8Mode) D.digiRestoringUntil = Date.now() + 15000;
  try {
    await r.connect();
    // Never start out transmitting: whatever happened before (a crash, a hung page restarted by the watchdog, the app
    // closed while keyed), PTT goes off as soon as the radio is connected.
    await catPttOff().catch(() => undefined);
    // A PTT line on the CAT port: held off too (a line on a second port is held off when it opens, and isn't opened
    // here: that would ask for the port on every connect).
    if ((D.settings.ptt?.method ?? 'cat').startsWith('cat-')) await r.setPtt(false).catch(() => undefined);
    applyCaps(r);
    // Opened on the Digital screen: go to where it was last used.
    if (D.settings.ft8Mode) {
      // Wait for the first reading of the radio, then go back (and don't record where it was before that).
      let tries = 0;
      const go = () => { if (D.st.connected && D.st.freqHz) { D.digiRestoringUntil = Date.now() + 3000; D.modeForScreen(true); } else if (++tries < 20) setTimeout(go, 300); else D.digiRestoringUntil = 0; };
      setTimeout(go, 300);
    }
    D.log('info', `Connected: ${r.state.model}`);
    D.flash(`Connected: ${r.state.model}`);
    void useRigAudio(r.state.model);
    // A radio not yet confirmed on real hardware: say so once, and ask for a report.
    const tl = (r as unknown as { transport?: { label?: string } }).transport?.label ?? '';
    if (needsRadioNotice(D.settings.rig, tl) && !navigator.webdriver) setTimeout(() => showRadioNotice(D.settings.rig, rigInfo(D.settings.rig).label, r.controls && r.setControl ? () => D.checkControls?.() : undefined), 2500);
    if (D.settings.keepAwake && 'wakeLock' in navigator) { try { D.wakeLock = await navigator.wakeLock.request('screen'); } catch { /* not allowed */ } }
    return true;
  } catch (e) {
    D.log('err', (e as Error).message);
    // A serial radio that didn't answer: wrong model, port or speed is the usual reason, which Find my radio sorts out.
    const hint = !isNetRig(D.settings.rig) && D.settings.rig !== 'manual' && serialSupported() && /no (reply|answer)|timed? ?out|didn't answer/i.test((e as Error).message)
      ? '\n\nNot sure it\'s the right radio, port or speed? Settings → Radio → Find my radio can work it out.' : '';
    if (!quiet) alert((e as Error).message + hint);
    D.radio = null;
    // Let go of the port this attempt opened, so it doesn't linger.
    await r.disconnect().catch(() => undefined);
    D.render(emptyState());
    return false;
  }
}
$('#btnConnect').addEventListener('click', async () => {
  if (D.radio && D.st.connected) {
    userDisconnect = true;
    await D.radio.disconnect(); D.radio = null;
    await closeKeyer();
    await D.wakeLock?.release().catch(() => undefined); D.wakeLock = null;
    return;
  }
  await connectRadio(false);
});
// ---- CAT port: remembered, fixed, or ask ----
/** Port chosen during this connect attempt (saved once the radio answers). */
let portChosen: { key: string; label: string; auto: boolean } | null = null;
let portAskNow = false;
/** Resolves with the port list instead of connecting (Settings → Radio → Find ports, in the desktop app). */
let portListOnly: ((ports: { key: string; label: string }[]) => void) | null = null;
/** Electron, Find my radio: the next port list is wanted whole, or the next request should get this port. */
type ElectronPort = { portId: string; portName: string; displayName?: string; vendorId?: string; productId?: string };
let portListFull: ((ports: ElectronPort[]) => void) | null = null;
let portById: string | null = null;
/** "Other radio (no CAT)": nothing to open, just start using it (it remembers where it was set). */
function makeManual() {
  const cfg = (D.settings.manualRig ??= defaultManualRig());
  D.catTransport = null;
  return new ManualRadio(cfg, (hz, mode) => { cfg.freqHz = hz; cfg.mode = mode; save(D.settings); });
}
/** A Bluetooth serial adapter (paired in Android's settings): the remembered one, or pick from the paired list. */
async function pickBluetooth(ask: boolean): Promise<BluetoothTransport> {
  const ph = D.settings.phone;
  if (!ask && ph.btAddress) return new BluetoothTransport({ name: ph.btName || ph.btAddress, address: ph.btAddress });
  const list = await listBluetooth();
  if (!list.length) throw new Error('No paired Bluetooth devices. Pair the radio\'s Bluetooth serial adapter in Android\'s Bluetooth settings first.');
  const dev = await choose('Bluetooth adapter', 'Paired devices. Pick the radio\'s Bluetooth serial (CAT) adapter.', list.map((d) => ({ label: d.name, sub: d.address, value: d })));
  if (!dev) { const e = new Error('cancelled'); e.name = 'NotFoundError'; throw e; }
  ph.btAddress = dev.address; ph.btName = dev.name; save(D.settings);
  return new BluetoothTransport(dev);
}
let connecting = false;
async function connectRadio(ask: boolean): Promise<void> {
  if (D.settings.rig === 'manual') { await attach(makeManual()); return; }
  // One connect at a time: a second press (or the USB plug-in event) while one is under way would open the port twice.
  if (connecting && !ask) return;
  connecting = true;
  try { await connectRadioNow(ask); } finally { connecting = false; }
}
/** rigctld or FLRig over the network. */
function makeNetRadio(): Radio & { stopCw?: () => void } {
  const n = D.settings.netRig ?? { host: 'localhost', port: NET_PORTS[D.settings.rig], maxW: 100 };
  const t = new TcpTransport(n.host, n.port);
  D.catTransport = null;
  lastUsbDev = null; lastSerialInfo = null;
  return D.settings.rig === 'flrig' ? new FlrigRadio(t, n.host) : D.settings.rig === 'flex' ? new FlexRadio(t, { maxW: n.maxW }) : new RigctldRadio(t, { maxW: n.maxW });
}
async function connectRadioNow(ask: boolean): Promise<void> {
  if (isNetRig(D.settings.rig)) { await attach(makeNetRadio()); return; }
  const cp = D.settings.catPort;
  portAskNow = ask || cp.mode === 'ask';
  portChosen = null;
  try {
    const t = isAndroid() && D.settings.phone.useBluetooth ? await pickBluetooth(portAskNow)
      : await pickSerial({ baudRate: D.settings.baudRate, stopBits: D.settings.stopBits, ...D.catLines(), usbVendorIds: isYaesuNew(D.settings.rig) || isIcom(D.settings.rig) ? [D.SILABS] : undefined,
        portKey: portAskNow ? undefined : cp.key || undefined });
    if (t instanceof AndroidUsbTransport) portChosen = { key: usbKey(t.dev), label: usbLabel(t.dev), auto: t.autoPicked };
    lastUsbDev = t instanceof AndroidUsbTransport ? { dev: t.dev, baudRate: D.settings.baudRate, stopBits: D.settings.stopBits } : null;
    lastSerialInfo = t instanceof WebSerialTransport ? t.portInfo : null;
    const ok = await attach(await makeRadio(t), !!portChosen?.auto);
    if (ok && portChosen && cp.mode === 'auto') { D.settings.catPort = { ...cp, key: portChosen.key, label: portChosen.label }; save(D.settings); }
    // The remembered port didn't answer: ask which port to use.
    if (!ok && portChosen?.auto) { D.flash(`No answer on ${portChosen.label} — choose the radio's port`, true); await connectRadioNow(true); }
  } catch (e) { if ((e as Error).name !== 'NotFoundError') D.log('err', (e as Error).message); }
  finally { portAskNow = false; }
}
$('#btnDemo').addEventListener('click', () => {
  if (D.settings.rig === 'flex') { void attach(new FlexRadio(new SimFlexTransport(), { maxW: 100 })); return; }
  if (isNetRig(D.settings.rig)) { D.flash('No demo for rigctld or FLRig: start one and press Connect', true); return; }
  // Icom: the CI-V simulator (it answers at the G90's address).
  const ic = icomModel(D.settings.rig);
  if (ic) { void attach(new Icom(Object.assign(new SimG90Transport(), { vd: 130 }), ic, { address: 0x70 })); return; }
  // Other Xiegus: the same CI-V simulator, at its address. FT-817 family: the binary-CAT simulator.
  if (isXiegu(D.settings.rig) && D.settings.rig !== 'g90') { D.catTransport = new SimG90Transport(); void attach(new G90(D.catTransport, { model: XIEGU_MODELS[D.settings.rig as XieguModelId], address: 0x70 })); return; }
  if (isFt817Family(D.settings.rig)) { void makeRadio(new SimFt817Transport()).then((r) => attach(r)); return; }
  if (isKenwoodFamily(D.settings.rig)) { void makeRadio(new SimKenwoodTransport(D.settings.rig)).then((r) => attach(r)); return; }
  if (isYaesuNew(D.settings.rig) && D.settings.rig !== 'ft710') { const m = yaesuModel(D.settings.rig); void makeRadio(Object.assign(new SimFt710Transport(), { id: m.ids[0], ftx1: m.id === 'ftx1', pc: Math.min(50, m.maxW) })).then((r) => attach(r)); return; }
  void (D.settings.rig === 'manual' ? Promise.resolve(makeManual()) : makeRadio(D.settings.rig === 'g90' ? new SimG90Transport() : D.settings.rig === 'qmx' ? new SimQmxTransport() : D.settings.rig === 'trusdx' ? new SimTrUsdxTransport() : new SimFt710Transport())).then((r) => attach(r));
});
async function makeRadio(t: Transport): Promise<Radio & { stopCw?: () => void }> {
  D.catTransport = t;
  const pollMs = pollMsFor(D.settings.pollRate);
  const ic = icomModel(D.settings.rig);
  if (ic) return new Icom(t, ic, { address: D.settings.civAddr, pollMs });
  if (isXiegu(D.settings.rig)) { const m = XIEGU_MODELS[D.settings.rig as XieguModelId]; return new G90(t, { model: m, address: D.settings.civAddr ?? m.address, pollMs }); }
  if (isFt817Family(D.settings.rig)) return new Ft817(t, D.settings.rig, { pollMs });
  if (isKenwoodFamily(D.settings.rig)) return new Kenwood(t, { model: D.settings.rig, pollMs });
  // The UV-K5 (CEC) driver loads only when that radio is picked.
  if (D.settings.rig === 'uvk5cec') return new (await import('../radio/uvk5cec')).UvK5Cec(t, { freqHz: D.settings.uvk5Freq, hfBands: !!D.settings.uvk5HfBands, remember: (hz) => { D.settings.uvk5Freq = hz; save(D.settings); } });
  return D.settings.rig === 'qmx' ? new Qmx(t, { pollMs }) : D.settings.rig === 'trusdx' ? new TrUsdx(t, { pollMs }) : new Ft710(t, { cwMemorySlot: D.settings.cwSlot, model: yaesuModel(isYaesuNew(D.settings.rig) ? D.settings.rig : 'ft710'), pollMs });
}
/** Fit the rig bar to what the connected radio can do. */
function applyCaps(r: Radio) {
  // No Tune button for radios without a tuner DitDahDeck can start (QMX, (tr)uSDX).
  const pw = inp('#power');
  pw.min = String(r.caps.minPowerW); pw.max = String(r.caps.maxPowerW);
  // Radios whose power is set on the radio, not over CAT
  const fixedPower = r instanceof Ft817 || r instanceof Qmx || r instanceof TrUsdx || !!r.sendFt8Tones;
  pw.disabled = fixedPower;
  pw.title = fixedPower ? 'Power is set on the radio itself' : 'Power';
  const sel = $('#rigMode') as HTMLSelectElement;
  // Only the bands this radio has.
  const rb = $('#rigBand') as HTMLSelectElement;
  const okBands = r.caps.bands;
  rb.innerHTML = `${myBands().filter((b) => !okBands || okBands.includes(b.name)).map((b) => `<option value="${b.name}">${b.name}m</option>`).join('')}<option value="" hidden>—</option>`;
  rb.value = bandOf(D.st.freqHz)?.name ?? '';
  D.ft8.refreshBands();
  sel.innerHTML = RIG_MODES.filter((m) => r.caps.modes.includes(m)).map((m) => `<option value="${m}">${r.caps.modeLabels?.[m] ?? m}</option>`).join('');
  sel.value = D.st.mode;
  // The CW panel is always available: the decoder works on any radio. Sending needs CAT CW (FT-710, QMX) or a
  // keying line or the audio tone (Settings → Radio → CW sending); without one the panel says so.
  const cw = (!!r.caps.hasCwTextSend && !!r.sendCw) || lineKeying();
  const b = $('#btnCwToggle') as HTMLButtonElement;
  b.disabled = false;
  b.title = cw ? 'CW: keyboard, macros and decoder' : `CW decoder. ${r.state.model} has no CAT command for sending CW text: to send, pick a keying line or Audio tone (no cable) in Settings → Radio → CW sending`;
  D.cwstripUi.cwCanSend = cw;
  D.updateCwStrip();
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && D.st.connected && D.settings.keepAwake && 'wakeLock' in navigator && !D.wakeLock) {
    try { D.wakeLock = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
  }
});

// Port chooser for Electron and Android.
const dlgChoose = $('#dlgChoose') as HTMLDialogElement;
function choose<T>(title: string, hint: string, items: { label: string; sub?: string; value: T }[]): Promise<T | null> {
  return new Promise((resolve) => {
    $('#chooseTitle').textContent = title;
    $('#chooseHint').textContent = hint;
    const list = $('#chooseList');
    list.innerHTML = '';
    let picked: T | null = null;
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button'; b.style.textAlign = 'left';
      b.innerHTML = `${esc(it.label)}${it.sub ? `<br><span class="hint">${esc(it.sub)}</span>` : ''}`;
      b.addEventListener('click', () => { picked = it.value; dlgChoose.close(); });
      list.append(b);
    });
    if (!items.length) list.innerHTML = '<p class="hint">No serial ports found. Is the radio on and the USB cable connected?</p>';
    dlgChoose.addEventListener('close', () => resolve(picked), { once: true });
    dlgChoose.showModal();
  });
}
const portHint = () => D.settings.rig === 'g90'
  ? 'Pick the USB serial adapter plugged into the G90 head\'s COMM port (often CH340 or CP2102).'
  : isXiegu(D.settings.rig) ? `Pick the ${rigInfo(D.settings.rig).label}'s USB serial port (or the adapter on its CI-V jack).`
  : isFt817Family(D.settings.rig) ? `Pick the USB serial port of the CAT cable on the ${rigInfo(D.settings.rig).label}.`
  : isKenwoodFamily(D.settings.rig) ? (kenwoodModel(D.settings.rig).usbAudio ? `Pick the ${rigInfo(D.settings.rig).label}'s USB serial port (not its sound card).` : `Pick the USB serial port of the ${rigInfo(D.settings.rig).label}'s CAT cable.`)
  : isYaesuNew(D.settings.rig) && D.settings.rig !== 'ft710' ? `The ${rigInfo(D.settings.rig).label} shows two ports. Pick the Enhanced COM port, usually the first.`
  : D.settings.rig === 'qmx' ? 'Pick the QMX\'s USB serial port (it appears with a USB sound card; pick the serial one).'
  : D.settings.rig === 'uvk5cec' ? 'Pick the AIOC\'s (or the programming cable\'s) USB serial port. On the radio: Menu → DIG.M → ON (then turn it off and on), and long-press MENU on the main screen to open its FT8 screen.'
  : D.settings.rig === 'trusdx' ? 'Pick the (tr)uSDX\'s USB serial port (usually CH340 / USB-SERIAL).'
  : isIcom(D.settings.rig) ? `Pick the ${rigInfo(D.settings.rig).label}'s USB serial port (Silicon Labs CP210x).`
  : 'The FT-710 shows two ports. Pick the Enhanced COM port (CAT-1), usually the first.';
if (platform === 'electron') {
  window.ditdahdeckNative!.onSerialPortList(async (ports) => {
    const label = (p: (typeof ports)[number]) => `${p.displayName || p.portName}${p.displayName && p.portName ? ` (${p.portName})` : ''}`;
    if (portListOnly) { const f = portListOnly; portListOnly = null; f(ports.map((p) => ({ key: p.portName, label: label(p) }))); window.ditdahdeckNative!.chooseSerialPort(''); return; }
    if (portListFull) { const f = portListFull; portListFull = null; f(ports); window.ditdahdeckNative!.chooseSerialPort(''); return; }
    if (portById) { const id = portById; portById = null; window.ditdahdeckNative!.chooseSerialPort(ports.some((p) => p.portId === id) ? id : ''); return; }
    if (keyPortPick) {
      const kpk = keyPortPick; keyPortPick = null;
      const f = kpk.done;
      const kp = ports.find((p) => p.portName === kpk.key);
      if (kp) { f({ key: kp.portName, label: label(kp) }); window.ditdahdeckNative!.chooseSerialPort(kp.portId); return; }
      const id = await choose(kpk.title, kpk.hint, ports.map((p) => ({ label: p.displayName || p.portName, sub: p.portName, value: p.portId })));
      const p = ports.find((x) => x.portId === id);
      f(p ? { key: p.portName, label: label(p) } : null);
      window.ditdahdeckNative!.chooseSerialPort(id ?? '');
      return;
    }
    // Remembered or fixed port present: use it without asking.
    const cp = D.settings.catPort;
    const known = !portAskNow && cp.key ? ports.find((p) => p.portName === cp.key) : undefined;
    if (known) { portChosen = { key: known.portName, label: label(known), auto: true }; window.ditdahdeckNative!.chooseSerialPort(known.portId); return; }
    const id = await choose('Choose the radio port', portHint(), ports.map((p) => ({
      label: p.displayName || p.portName,
      sub: `${p.portName}${p.vendorId ? ` · USB ${Number(p.vendorId).toString(16)}:${Number(p.productId).toString(16)}` : ''}`,
      value: p.portId,
    })));
    const p = ports.find((x) => x.portId === id);
    if (p) portChosen = { key: p.portName, label: label(p), auto: false };
    window.ditdahdeckNative!.chooseSerialPort(id ?? '');
  });
}
/** Ports for the Settings list. */
async function findPorts(): Promise<{ key: string; label: string }[]> {
  if (platform === 'android') return (await listUsbSerial()).map((d) => ({ key: usbKey(d), label: usbLabel(d) }));
  if (platform === 'electron') {
    return new Promise((resolve) => {
      portListOnly = resolve;
      navigator.serial.requestPort({}).catch(() => undefined);
      setTimeout(() => { if (portListOnly === resolve) { portListOnly = null; resolve([]); } }, 4000);
    });
  }
  return [];
}
// ---- Find my radio: ask each serial port who's there (src/radio/detect.ts) ----
/** The serial ports to look at, each able to open itself at any speed with DTR and RTS off. */
async function portsToProbe(): Promise<{ probe: PortToProbe; key: string }[]> {
  const ser = (baudRate: number, stopBits: 1 | 2) => ({ baudRate, stopBits, dtr: false, rts: false });
  if (platform === 'android') {
    return (await listUsbSerial()).map((d) => ({
      key: usbKey(d),
      probe: { label: usbLabel(d), name: d.name, vendorId: d.vendorId, productId: d.productId, async open(b: number, sb: 1 | 2) { const t = new AndroidUsbTransport(d, ser(b, sb)); await t.open(); return t; } },
    }));
  }
  const wrap = (port: SerialPort, label: string, name?: string) => ({
    label, name, vendorId: port.getInfo().usbVendorId, productId: port.getInfo().usbProductId,
    async open(b: number, sb: 1 | 2) { const t = new WebSerialTransport(ser(b, sb), port); await t.open(); return t; },
  });
  if (platform === 'electron') {
    const list = await new Promise<ElectronPort[]>((resolve) => {
      portListFull = resolve;
      navigator.serial.requestPort({}).catch(() => undefined);
      setTimeout(() => { if (portListFull === resolve) { portListFull = null; resolve([]); } }, 4000);
    });
    const out: { probe: PortToProbe; key: string }[] = [];
    for (const p of list) {
      portById = p.portId;
      const port = await navigator.serial.requestPort({}).catch(() => null);
      portById = null;
      const label = `${p.displayName || p.portName}${p.displayName && p.portName ? ` (${p.portName})` : ''}`;
      if (port) out.push({ key: p.portName, probe: wrap(port, label, p.displayName || p.portName) });
    }
    return out;
  }
  // Browser: the ports this site was allowed to use, or ask for one.
  let granted = await WebSerialTransport.granted();
  if (!granted.length) { const p = await navigator.serial.requestPort({}).catch(() => null); granted = p ? [p] : []; }
  return granted.map((p, i) => ({ key: '', probe: wrap(p, `Port ${i + 1}`) }));
}
interface RadioFound { rig: RigModel; baud: number; stopBits: 1 | 2; civAddr?: number; port: { key: string; label: string } | null; detail: string }
let finding = false;
/** Look for the radio on every port. Disconnects first (the port can't be opened twice). */
async function findMyRadio(note: (s: string) => void, ft817 = false): Promise<RadioFound | null> {
  if (finding) return null;
  if (!serialSupported()) { note('This browser can\'t use serial ports: use the DitDahDeck app, or Chrome or Edge.'); return null; }
  finding = true;
  try {
    if (D.radio && D.st.connected) { note('Disconnecting the radio to look…'); userDisconnect = true; await D.radio.disconnect(); D.radio = null; await closeKeyer(); }
    note('Looking for serial ports…');
    const ports = await portsToProbe();
    if (!ports.length) { note('No serial ports found. Is the radio on and its USB cable connected? (A radio with no CAT, like the Pebble HF, can\'t be found: pick Other radio.)'); return null; }
    const hit = await detectRadio(ports.map((p) => p.probe), { log: note, ft817 });
    if (!hit) { note(`No radio answered on ${ports.length} port${ports.length === 1 ? '' : 's'}. Check it's on and its CAT/USB cable is in${ft817 ? '' : ' (for an FT-817/818/857/897, tick that box and look again)'}; a radio with no CAT (Pebble HF, handhelds) can't be found.`); return null; }
    let rig = hit.found.rig;
    if (hit.found.alternatives?.length) {
      const pick = await choose('Which radio is it?', `It ${hit.found.detail}, which more than one radio uses.`, hit.found.alternatives.map((r) => ({ label: rigInfo(r).label, value: r })));
      if (!pick) { note('Cancelled'); return null; }
      rig = pick;
    }
    const key = ports.find((p) => p.probe === hit.port)!.key;
    const out: RadioFound = { rig, baud: hit.found.baud, stopBits: hit.found.stopBits, civAddr: hit.found.civAddr, port: key ? { key, label: hit.port.label } : null, detail: hit.found.detail };
    note(`Found: ${rigInfo(rig).label} on ${hit.port.label} at ${out.baud} baud (${out.detail}).`);
    return out;
  } catch (e) { note(`Couldn't finish looking: ${(e as Error).message}`); return null; }
  finally { finding = false; }
}
/** Put what was found into the Settings form (saved with Done). */
async function applyFoundToForm(f: RadioFound) {
  const sel = $('#sRig') as HTMLSelectElement;
  sel.value = f.rig; sel.dispatchEvent(new Event('change'));
  const baud = $('#sBaud') as HTMLSelectElement;
  if (![...baud.options].some((o) => o.value === String(f.baud))) baud.add(new Option(String(f.baud)));
  baud.value = String(f.baud);
  ($('#sStop') as HTMLSelectElement).value = String(f.stopBits);
  if (f.civAddr !== undefined) {
    const dflt = isXiegu(f.rig) ? XIEGU_MODELS[f.rig as XieguModelId].address : isIcom(f.rig) ? icomModel(f.rig)?.addr : undefined;
    inp('#civAddr').value = dflt === f.civAddr ? '' : f.civAddr.toString(16).toUpperCase();
  }
  if (f.port) {
    const ps = $('#sPort') as HTMLSelectElement;
    if (![...ps.options].some((o) => o.value === f.port!.key)) ps.add(new Option(f.port.label, f.port.key));
    ps.value = f.port.key;
  }
  // Its USB sound card, if one is there
  try {
    const { inputs, outputs } = await listAudioDevices();
    const i = guessRadioDevice(inputs, f.rig), o = guessRadioDevice(outputs, f.rig);
    if (i && [...($('#sF8In') as HTMLSelectElement).options].some((x) => x.value === i)) ($('#sF8In') as HTMLSelectElement).value = i;
    if (o && [...($('#sF8Out') as HTMLSelectElement).options].some((x) => x.value === o)) ($('#sF8Out') as HTMLSelectElement).value = o;
  } catch { /* no audio permission yet */ }
}
$('#sFind').addEventListener('click', async () => {
  const b = $('#sFind') as HTMLButtonElement;
  b.disabled = true;
  const f = await findMyRadio((s) => { $('#sFindNote').textContent = s; }, inp('#sFind817').checked);
  b.disabled = false;
  if (f) { await applyFoundToForm(f); $('#sFindNote').textContent += ' Settings filled in: press Done to keep them, then Connect.'; }
});
function renderPortSelect(found: { key: string; label: string }[] = []) {
  const cp = D.settings.catPort;
  const sel = $('#sPort') as HTMLSelectElement;
  const opts = [
    `<option value="@auto">Automatic: last port that worked${cp.mode === 'auto' && cp.label ? ` (${esc(cp.label)})` : ''}</option>`,
    '<option value="@ask">Ask every time I connect</option>',
    ...found.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`),
  ];
  if (cp.mode === 'fixed' && cp.key && !found.some((f) => f.key === cp.key)) opts.push(`<option value="${esc(cp.key)}">${esc(cp.label || cp.key)}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = cp.mode === 'fixed' ? cp.key : `@${cp.mode}`;
  $('#sPortNote').textContent = platform === 'web' ? 'In a browser the browser always asks for the port.'
    : 'Automatic connects to the port that worked last time and asks only if it is missing or does not answer.';
}
$('#sPortFind').addEventListener('click', async () => {
  $('#sPortNote').textContent = 'Looking for ports…';
  const found = await findPorts();
  renderPortSelect(found);
  // The same list fills the CW keying-port choice.
  const kv = ($('#sKeyPort') as HTMLSelectElement).value;
  keyPortsFound = found; renderKeyPortSelect(); renderPttSelect();
  if (found.some((f) => f.key === kv)) ($('#sKeyPort') as HTMLSelectElement).value = kv;
  if (!found.length) $('#sPortNote').textContent = 'No serial ports found. Is the radio on and the USB cable connected?';
  else { ($('#sPort') as HTMLSelectElement).value = found.find((f) => f.key === D.settings.catPort.key)?.key ?? ($('#sPort') as HTMLSelectElement).value; $('#sPortNote').textContent = `${found.length} port${found.length === 1 ? '' : 's'} found. ${portHint()}`; }
});
function readPortSelect(): Settings['catPort'] {
  const sel = $('#sPort') as HTMLSelectElement;
  const v = sel.value;
  if (v === '@ask') return { ...D.settings.catPort, mode: 'ask' };
  if (v === '@auto' || !v) return { ...D.settings.catPort, mode: 'auto' };
  return { mode: 'fixed', key: v, label: sel.selectedOptions[0]?.textContent ?? v };
}
// ---- CW keying on a second port (DTR/RTS) ----
/** Electron: the next port-list request is for a second port (CW keying or PTT), not the CAT port. */
let keyPortPick: { done: (p: { key: string; label: string } | null) => void; key: string; title: string; hint: string } | null = null;
let keyer: Keyer | null = null;
let keyerOpening: Promise<Keyer> | null = null;
let keyPortsFound: { key: string; label: string }[] = [];
/** This radio's own sound card (audiorig.ts): move the open radio audio and the Digital screen's output to it. */
async function useRigAudio(model: string) {
  // A rig profile for this radio that sets the sound card wins over the remembered one.
  const prof = D.settings.activeProfile ? D.settings.profiles.find((p) => p.name === D.settings.activeProfile) : undefined;
  if (prof && prof.rig === D.settings.rig && (prof.ft8Input || prof.ft8Output)) return;
  try {
    const { inputs, outputs } = await listAudioDevices();
    const ch = recallRigAudio(D.settings, inputs, outputs, guessRadioDevice);
    if (ch.inputChanged || ch.outputChanged) {
      save(D.settings);
      D.log('info', `Audio for the ${model}: ${inputs.find((d) => d.id === D.settings.ft8.input)?.label ?? 'default input'}`);
      if (ch.inputChanged && hubState().open) await reopenAudio(ch.inputChanged);
      window.dispatchEvent(new CustomEvent('ddd-rig-audio'));
    }
    if (rememberRigAudio(D.settings, inputs, outputs)) save(D.settings);
  } catch { /* no device list (permission): leave the audio as it is */ }
}
const lineKeying = () => D.settings.cwKey.method !== 'cat';
const cwKeyHint = 'Yaesu FT-710, FT-991, FTDX: the Standard COM port (usually the second of its two ports). QMX: its second USB serial port. Otherwise the interface wired to the key jack. Not the CAT port.';
function readCwKey(): Settings['cwKey'] {
  const method = ($('#sCwKey') as HTMLSelectElement).value as Settings['cwKey']['method'];
  const sel = $('#sKeyPort') as HTMLSelectElement;
  const key = sel.value === '@ask' ? '' : sel.value;
  return { method, key, label: key ? sel.selectedOptions[0]?.textContent ?? key : '' };
}
function renderKeyPortSelect() {
  const k = D.settings.cwKey;
  const sel = $('#sKeyPort') as HTMLSelectElement;
  const opts = ['<option value="@ask">Ask the first time I send CW</option>', ...keyPortsFound.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`)];
  if (k.key && !keyPortsFound.some((f) => f.key === k.key)) opts.push(`<option value="${esc(k.key)}">${esc(k.label || k.key)}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = k.key || '@ask';
  // The over-CAT choice and the notes are for the radio picked in Settings.
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const catOpt = ($('#sCwKey') as HTMLSelectElement).querySelector('option[value=cat]') as HTMLOptionElement;
  const noCatCw = isXiegu(rig) || rig === 'trusdx' || isFt817Family(rig);
  catOpt.textContent = noCatCw ? `Over CAT (the ${rigInfo(rig).label} can't: use DTR, RTS or the audio tone)` : rig === 'qmx' ? 'The QMX\'s text buffer, over CAT' : isKenwoodFamily(rig) ? 'Radio\'s keyer (KY text), over CAT' : 'Radio\'s keyer memory, over CAT';
  catOpt.disabled = noCatCw;
  if (noCatCw && ($('#sCwKey') as HTMLSelectElement).value === 'cat') ($('#sCwKey') as HTMLSelectElement).value = 'dtr';
  const m = ($('#sCwKey') as HTMLSelectElement).value;
  const radioName = rigInfo(rig).label;
  ($('#sKeyPortWrap') as HTMLElement).hidden = m === 'cat' || m.startsWith('cat-') || m === 'tone';
  ($('#btnKeyTest') as HTMLElement).hidden = m === 'cat';
  ($('#sSlotWrap') as HTMLElement).style.opacity = m === 'cat' ? '' : '.5';
  $('#sCwKeyNote').textContent = m === 'tone'
    ? `For radios with no CW over CAT and no keying cable. DitDahDeck plays a clean keyed tone (soft edges, no clicks) through "Audio to radio" with CAT PTT on: for each message it switches the ${radioName} from CW to ${rigInfo(rig).dataMode} with the dial set so the signal lands exactly on the frequency you're listening to, sends, and switches back. On the air it's CW (J2A, which counts as CW in the US). Turn the radio's compressor / speech processor off${rig === 'g90' ? ' (CMP on the G90: it can\'t be switched over CAT)' : ''}, and use the same audio level as FT8 (ALC barely moving). It's semi break-in (the radio switches for each message); a keying cable is better where you can use one. "Test key" sends a 2-second tone.`
    : m.startsWith('cat-')
    ? `DitDahDeck makes the dots and dashes and keys the ${methodLine(m)!.toUpperCase()} line of the CAT port itself.${rig === 'qmx' ? ' QMX: set CW → Key from USB DTR to USB 1 (firmware 1.03 or later). On Linux, keying the QMX\'s own USB port may not work; a USB serial adapter (FTDI, CH340) on the key jack does.' : rig === 'trusdx' ? ' Not for the (tr)uSDX: its DTR must stay on and its RTS keys the transmitter.' : ''} Use CW mode with break-in on. "Test key" holds the key down for 2 seconds.`
    : m === 'cat'
    ? (rig === 'qmx' ? 'The QMX sends the text from its buffer (KY) at its own keyer speed.'
      : isKenwoodFamily(rig) ? `The ${radioName}'s keyer sends the text (KY), at the keyer speed set here.`
      : isIcom(rig) ? `The ${radioName}'s keyer sends the text (CI-V), at the keyer speed set here.`
      : rig === 'flex' ? 'The FlexRadio\'s CWX keyer sends the text, at the keyer speed set here.'
      : isNetRig(rig) ? `${radioName.split(' (')[0]} passes the text to the radio's keyer, if the radio takes CW text over CAT. If nothing goes out, use DTR keying instead.`
      : `The ${radioName} sends text loaded into a CW memory; that memory must be set to TEXT on the radio. If nothing goes out, use DTR keying instead.`)
    : `DitDahDeck makes the dots and dashes and keys the ${m.toUpperCase()} line of a second serial port (not the CAT port)${rig === 'g90' || rig === 'trusdx' ? `, for example a Digirig's, wired to the ${rigInfo(rig).label}'s key jack`  : rig === 'ft710' ? ': the FT-710\'s Standard COM port. FT-710 menus: PC KEYING = ' + m.toUpperCase() + ', and RPTT SELECT must NOT be ' + m.toUpperCase() + ' (set it to OFF — DitDahDeck switches transmit over CAT). If the radio clicks in and out of transmit but sends nothing, that line is working the PTT instead of the CW key: fix RPTT SELECT / PC KEYING' : ''}. Use CW mode with break-in on; speed follows DitDahDeck's WPM. "Test key" holds the key down for 2 seconds: you should see power out on the ${radioName}.${platform === 'web' ? ' (Browser: needs Chrome or Edge.)' : ''}`;
}
$('#sCwKey').addEventListener('change', () => { renderKeyPortSelect(); renderPttSelect(); });

/** Settings → Radio: Transmit (PTT) and the CAT port's lines, with notes for the radio picked. */
function readPtt(): Settings['ptt'] {
  const method = ($('#sPtt') as HTMLSelectElement).value as NonNullable<Settings['ptt']>['method'];
  const sel = $('#sPttPort') as HTMLSelectElement;
  const key = sel.value === '@ask' ? '' : sel.value;
  return { method, key, label: key ? sel.selectedOptions[0]?.textContent ?? key : '' };
}
const readLines = (): Settings['serialLines'] => ({ dtr: ($('#sDtr') as HTMLSelectElement).value as 'auto', rts: ($('#sRts') as HTMLSelectElement).value as 'auto' });
function renderPttSelect() {
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const manual = rig === 'manual';
  const p = D.settings.ptt ?? defaultPtt();
  const sel = $('#sPttPort') as HTMLSelectElement;
  const opts = ['<option value="@ask">Ask the first time it transmits</option>', ...keyPortsFound.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`)];
  if (p.key && !keyPortsFound.some((f) => f.key === p.key)) opts.push(`<option value="${esc(p.key)}">${esc(p.label || p.key)}</option>`);
  const keep = sel.value;
  sel.innerHTML = opts.join('');
  sel.value = keep && [...sel.options].some((o) => o.value === keep) ? keep : p.key || '@ask';
  const ps = $('#sPtt') as HTMLSelectElement;
  // Without CAT there's no CAT port: no CAT command and no CAT-port lines.
  for (const o of ps.options) o.disabled = (manual || isNetRig(rig)) && (o.value === 'cat-rts' || o.value === 'cat-dtr');
  (ps.querySelector('option[value=cat]') as HTMLOptionElement).textContent = manual ? 'Nothing: I key the radio myself' : 'CAT command';
  if ((manual || isNetRig(rig)) && ps.value.startsWith('cat-')) ps.value = manual ? 'vox' : 'cat';
  const m = ps.value;
  const usesPort = m.startsWith('port-');
  ($('#sPttPortWrap') as HTMLElement).hidden = !usesPort;
  ($('#btnPttTest') as HTMLElement).hidden = m === 'cat' || m === 'vox';
  const cw = ($('#sCwKey') as HTMLSelectElement).value;
  const clash = methodLine(m) && methodLine(m) === methodLine(cw) && m.startsWith('cat-') === cw.startsWith('cat-');
  const name = rigInfo(rig).label.replace(/ \(network.*\)$/, '');
  $('#sPttNote').textContent = (clash ? '⚠ CW keying uses the same line: pick the other line for one of them. ' : '') + ({
    cat: manual ? 'DitDahDeck won\'t try to transmit (the Digital screen can\'t send). Use the radio\'s PTT, or pick VOX or a Digirig\'s RTS.' : `DitDahDeck tells the ${name} to transmit over CAT. Best for most radios.`,
    vox: 'DitDahDeck sends audio and the interface (SignaLink) or the radio\'s VOX keys the transmitter. Turn VOX on and set its delay short.',
    'cat-rts': `The CAT port's RTS line keys the transmitter.${rig === 'ft710' ? ' FT-710: set RPTT SELECT to RTS for the modes you use (and PC KEYING not to RTS).' : rig === 'trusdx' ? ' (tr)uSDX: RTS keys it, as its manual says.' : ''}`,
    'cat-dtr': `The CAT port's DTR line keys the transmitter.${rig === 'ft710' ? ' FT-710: set RPTT SELECT to DTR (and PC KEYING not to DTR).' : rig === 'trusdx' ? ' Not for the (tr)uSDX: its DTR must stay on.' : ''}`,
    'port-rts': 'The RTS line of another port keys the transmitter: a Digirig\'s PTT works this way (its port shows as CP210x). Keep the radio\'s CAT on its own port.',
    'port-dtr': 'The DTR line of another port keys the transmitter (some home-made and CH340 interfaces).',
  } as Record<string, string>)[m];
  renderLinesNote();
}
function renderLinesNote() {
  const rig = ($('#sRig') as HTMLSelectElement).value as RigModel;
  const l = readLines()!;
  const now = lineStates(rig, l, readPtt(), readCwKey());
  ($('#sLinesRow') as HTMLElement).hidden = rig === 'manual' || isNetRig(rig);
  ($('#sLinesNote') as HTMLElement).hidden = rig === 'manual' || isNetRig(rig);
  const usual = rig === 'trusdx' ? 'the (tr)uSDX needs DTR on and RTS off (RTS keys it)' : rig === 'qmx' ? 'both off: with CW → Key from USB DTR set, DTR on would key the QMX' : rig === 'ft710' ? 'both off, so the FT-710 doesn\'t transmit if RPTT SELECT or PC KEYING is set to one of them' : 'both off, so nothing keys the radio by accident';
  $('#sLinesNote').textContent = `While connected: DTR ${now.dtr ? 'on' : 'off'}, RTS ${now.rts ? 'on' : 'off'}. Radio's usual: ${usual}. Turn one on only if your interface needs it (some take power from it).${l.rts === 'on' && rig === 'trusdx' ? ' ⚠ RTS on keys the (tr)uSDX.' : ''}`;
}
$('#sPtt').addEventListener('change', renderPttSelect);
$('#sDtr').addEventListener('change', renderLinesNote);
$('#sRts').addEventListener('change', renderLinesNote);
$('#btnPttTest').addEventListener('click', async () => {
  const p = readPtt()!;
  if (!D.radio || !D.st.connected) { D.flash('Connect the radio first', true); return; }
  if (JSON.stringify(p) !== JSON.stringify(D.settings.ptt)) { D.flash('Close Settings and connect again to use the new PTT setting, then test', true); return; }
  if (!(await D.powerOk('digital'))) return;
  try {
    D.flash('Transmitting for 2 seconds: watch the radio');
    await D.setPtt(true, 5000);
    setTimeout(() => void D.setPtt(false).catch((e) => D.flash((e as Error).message, true)), 2000);
  } catch (e) { await D.setPtt(false).catch(() => undefined); D.flash((e as Error).message, true); }
});
$('#btnKeyTest').addEventListener('click', async () => {
  const k = readCwKey();
  if (k.method === 'cat') { D.flash('Test key is for DTR / RTS keying', true); return; }
  if (!D.radio || !D.st.connected) { D.flash('Connect the radio first', true); return; }
  if (!D.st.mode.startsWith('CW')) { D.flash('Put the radio in CW mode first', true); return; }
  if (JSON.stringify(k) !== JSON.stringify(D.settings.cwKey)) { D.settings.cwKey = k; save(D.settings); await closeKeyer(); }
  try {
    const kr = await getKeyer();
    if (k.method !== 'tone') await (D.radio as { prepareLineKeying?: () => Promise<void> }).prepareLineKeying?.();
    if (k.method === 'tone' && !(await D.powerOk('CW'))) return;
    D.flash(k.method === 'tone' ? 'Sending a 2-second tone — watch the PO and ALC meters' : `Key down 2 s on ${kr.label} (${k.method.toUpperCase()}) — watch the PO meter`);
    await kr.hold(2000);
    setTimeout(() => { void (D.radio as { endLineKeying?: () => Promise<void> } | null)?.endLineKeying?.(); }, 800);
  } catch (e) { D.flash((e as Error).message, true); }
});
async function closeKeyer() { const k = keyer; keyer = null; keyerOpening = null; if (k) await k.close(); }
/**
 * Open a second serial port to key one of its lines (CW keying or PTT). `pick` remembers the choice.
 * Desktop: Web Serial (the Mac/Windows/Linux app asks which port the first time); Android: one extra USB port.
 */
async function openSecondPort(line: KeyLine, saved: { key: string; label: string }, pick: (p: { key: string; label: string }) => void, title: string, hint: string): Promise<KeyPort> {
  if (platform === 'android') {
    const devs = await listUsbSerial();
    let dev = saved.key ? devs.find((d) => usbKey(d) === saved.key) : undefined;
    if (!dev) {
      const cat = D.settings.catPort.key;
      const choices = devs.filter((d) => usbKey(d) !== cat);
      dev = (await choose(title, hint, choices.map((d) => ({ label: usbLabel(d), sub: `${d.driver} · USB ${d.vendorId.toString(16)}:${d.productId.toString(16)}`, value: d })))) ?? undefined;
      if (!dev) throw new Error('No port chosen');
      pick({ key: usbKey(dev), label: usbLabel(dev) });
    }
    return new AndroidKeyPort(dev, line);
  }
  if (!webSerialSupported()) throw new Error('This browser can\'t use serial ports');
  let sp: SerialPort;
  let label = saved.label;
  if (platform === 'electron') {
    const picked = new Promise<{ key: string; label: string } | null>((r) => { keyPortPick = { done: r, key: saved.key, title, hint }; });
    const req = navigator.serial.requestPort({});
    const p = await picked;
    if (!p) { await req.catch(() => undefined); throw new Error('No port chosen'); }
    sp = await req;
    label = p.label;
    if (p.key !== saved.key) pick(p);
  } else sp = await navigator.serial.requestPort({});
  return new WebSerialKeyPort(sp, line, label || 'serial port');
}
/** One line of the CAT port as a keying "port" (QMX: Key from USB DTR = USB 1). */
const catLinePort = (line: KeyLine): KeyPort => ({
  label: 'the CAT port', open: async () => undefined,
  set: (on) => D.setCatLine(line, on), close: async () => { await D.setCatLine(line, false).catch(() => undefined); },
});
async function openKeyer(): Promise<Keyer> {
  const m = D.settings.cwKey.method;
  if (m === 'tone') {
    D.log('info', 'CW by audio tone: keyed tone in the data mode, CAT PTT');
    return new ToneKeyer({
      radio: () => (D.radio && D.st.connected ? { state: D.st, caps: D.radio.caps, setMode: (x) => D.radio!.setMode(x as never), setFreq: (hz) => D.radio!.setFrequency(hz), setPtt: (on) => D.setPtt(on) } : null),
      play: (smp, rate, onEnd) => playToRadio(smp, rate, D.settings.ft8.output, D.settings.ft8.level, onEnd),
      dataMode: () => rigInfo(D.settings.rig).dataMode,
      pitch: () => D.settings.tuning?.cwOffset ?? 700,
      note: (msg) => D.flash(msg),
    });
  }
  const line: KeyLine = methodLine(m) ?? 'dtr';
  const port = m.startsWith('cat-') ? catLinePort(line)
    : await openSecondPort(line, D.settings.cwKey, (p) => { D.settings.cwKey = { ...D.settings.cwKey, ...p }; save(D.settings); }, 'Choose the CW keying port', cwKeyHint);
  await port.open();
  D.log('info', `CW keying on ${port.label} (${line.toUpperCase()})`);
  return new LineKeyer(port);
}
async function getKeyer(): Promise<Keyer> {
  if (keyer) return keyer;
  keyerOpening ??= openKeyer().then((k) => (keyer = k)).finally(() => { keyerOpening = null; });
  return keyerOpening;
}
setUsbChooser((devices) => choose('Choose the radio port', portHint(), devices.map((d) => ({
  label: `${d.name} — port ${d.port + 1}`, sub: `${d.driver} · USB ${d.vendorId.toString(16)}:${d.productId.toString(16)}`, value: d,
}))));

  return {
    closeKeyer,
    connectRadio,
    findMyRadio,
    getKeyer,
    get keyer() { return keyer; },
    get lineKeying() { return lineKeying; },
    openSecondPort,
    pickBluetooth,
    readCwKey,
    get readLines() { return readLines; },
    readPortSelect,
    readPtt,
    get reconnecting() { return reconnecting; },
    renderKeyPortSelect,
    renderPortSelect,
    renderPttSelect,
    get userDisconnect() { return userDisconnect; }, set userDisconnect(v: typeof userDisconnect) { userDisconnect = v; },
  };
}
