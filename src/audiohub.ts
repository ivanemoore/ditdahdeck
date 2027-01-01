// One radio audio input, shared. The FT8 engine, the waterfall strip and the CW decoder all listen to the same
// stream instead of each opening the sound card: less work for the phone or computer, and only one USB audio
// stream for the radio's interface to keep up with.
// On Android with the radio's USB sound card, audio comes through Android's own audio system (nativeaudio.ts):
// Web Audio there also keeps a sound output running to the radio, and the FT-710 dropped off USB with that.
import { afterInputEnded, isComputerMic, openRadioInput } from './audiorate';
import { JsAnalyser, type AnalyserLike } from './analyser';
import { audioNote, nativeAudio, startNativeCapture, usbAudioInfo, type NativeCapture } from './nativeaudio';

export type SampleTap = (d: Float32Array, rate: number) => void;

export interface AudioUse {
  readonly sampleRate: number;
  /** The rate the device itself reports (0 if unknown). */
  readonly deviceRate: number;
  /** The device actually open (may differ from the one asked for if another user opened it first). */
  readonly deviceId: string;
  /** Listening through Android's own audio system rather than Web Audio. */
  readonly native: boolean;
  /** A spectrum analyser on this input (rebuild it after onReopen). */
  createAnalyser(fftSize: number, smoothing: number): AnalyserLike;
  /** Stop listening; the input closes when the last user lets go. */
  release(): void;
}

interface Base { deviceId: string; taps: Set<SampleTap>; users: number }
interface WebOpen extends Base {
  kind: 'web';
  ctx: AudioContext;
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  /** Between the input and everything listening: silent while only a computer's own microphone is open. */
  gate: GainNode;
  /** No input was chosen and the default is the computer's microphone: nothing hears it until the radio's comes. */
  micHeld: boolean;
  proc: ScriptProcessorNode;
  /** Watchdog: when audio last arrived, when it last had any sound in it, and whether it ever did. */
  lastCall: number; lastSound: number; hadSound: boolean;
}
interface NativeOpen extends Base {
  kind: 'native';
  rate: number;
  cap: NativeCapture;
  analysers: Set<JsAnalyser>;
}
type Open = WebOpen | NativeOpen;

let cur: Open | null = null;
let opening: Promise<Open> | null = null;
let log: ((m: string) => void) | null = null;
let infoLog: ((m: string) => void) | null = null;
export function setHubLog(f: (m: string) => void, info?: (m: string) => void) { log = f; infoLog = info ?? null; }

/** Use native audio: the Android app, a USB sound card plugged in, and the chosen input is it (or none chosen). */
async function wantNative(deviceId: string): Promise<boolean> {
  if (!nativeAudio()) return false;
  const info = await usbAudioInfo();
  if (!info?.usbIn || !info.permission) return false;
  if (!deviceId) return true;
  const devs = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
  const label = devs.find((d) => d.deviceId === deviceId)?.label ?? '';
  return !label || /usb/i.test(label);
}

async function openNative(deviceId: string): Promise<NativeOpen> {
  const taps = new Set<SampleTap>();
  const analysers = new Set<JsAnalyser>();
  const o: NativeOpen = { kind: 'native', deviceId, rate: 48000, taps, analysers, users: 0, cap: null as unknown as NativeCapture };
  o.cap = await startNativeCapture((d, r) => {
    o.rate = r;
    for (const a of analysers) a.push(d);
    for (const t of taps) { try { t(d, r); } catch (err) { log?.(`Audio listener failed: ${(err as Error).message}`); } }
  }, (reason) => { audioNote(`Radio audio stopped: ${reason}`); log?.(`Radio audio stopped: ${reason}`); });
  o.rate = o.cap.rate;
  const m = `Audio opened (Android audio): ${o.cap.device} ${o.cap.rate} Hz, ${o.cap.source}`;
  audioNote(m); infoLog?.(m);
  return o;
}

/** A radio's USB sound card (or interface) among the inputs, not a computer's own microphone. */
export const RADIO_INPUT = /usb|codec|digirig|signalink|pnp sound|c-media|qmx|ic-\d|ft-?\d|ts-\d|xiegu|g90|cm1\d\d/i;
export function radioInputOf(inputs: { deviceId: string; label: string }[]): { deviceId: string; label: string } | undefined {
  return inputs.find((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications' && RADIO_INPUT.test(d.label) && !isComputerMic(d.label));
}
const audioInputs = async () => (await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])).filter((d) => d.kind === 'audioinput');

async function openWeb(deviceId: string): Promise<WebOpen> {
  // No input chosen: the radio's sound card if there is one, rather than whatever the system's default is (on a Mac
  // often the built-in microphone, so the waterfall showed the room).
  if (!deviceId) { const r = radioInputOf(await audioInputs()); if (r) deviceId = r.deviceId; }
  let a = await openRadioInput(deviceId || undefined, !deviceId);
  let micHeld = false;
  const label = a.stream.getAudioTracks()[0]?.label ?? '';
  if (!deviceId && isComputerMic(label)) {
    // The names can only be read once an input is open: look again now.
    const r = radioInputOf(await audioInputs());
    if (r) {
      a.stream.getTracks().forEach((t) => t.stop()); void a.ctx.close().catch(() => undefined);
      deviceId = r.deviceId;
      a = await openRadioInput(deviceId);
    } else micHeld = true;
  }
  const source = a.ctx.createMediaStreamSource(a.stream);
  const gate = a.ctx.createGain();
  gate.gain.value = micHeld ? 0 : 1;
  const proc = a.ctx.createScriptProcessor(2048, 1, 1);
  const taps = new Set<SampleTap>();
  proc.onaudioprocess = (e) => {
    if (o.micHeld) { o.lastCall = Date.now(); return; }
    const d = e.inputBuffer.getChannelData(0), r = a.ctx.sampleRate;
    o.lastCall = Date.now();
    for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i]) > 1e-7) { o.lastSound = o.lastCall; o.hadSound = true; break; }
    for (const t of taps) { try { t(d, r); } catch (err) { log?.(`Audio listener failed: ${(err as Error).message}`); } }
  };
  const mute = a.ctx.createGain();
  mute.gain.value = 0;
  source.connect(gate).connect(proc).connect(mute).connect(a.ctx.destination);
  if (a.ctx.state === 'suspended') await a.ctx.resume();
  startWatchdog();
  const o: WebOpen = { kind: 'web', deviceId, ctx: a.ctx, stream: a.stream, source, gate, micHeld, proc, taps, users: 0, lastCall: Date.now(), lastSound: Date.now(), hadSound: false };
  const tr = a.stream.getAudioTracks()[0];
  tr?.addEventListener('ended', () => afterInputEnded(() => { if (cur === o && !o.micHeld) comeBack(tr.label); }));
  if (micHeld) waitForRadioInput(o, label);
  return o;
}

/**
 * Only the computer's microphone is there (the radio off or unplugged): listen to nothing, and switch to the radio's
 * sound card as soon as it appears (on each device change and every 5 s).
 */
let radioWatch: (() => void) | null = null;
function waitForRadioInput(o: WebOpen, micLabel: string) {
  radioWatch?.();
  audioNote(`Not listening on ${micLabel}: waiting for the radio's sound card`);
  (infoLog ?? log)?.(`The radio's sound card isn't connected, so nothing is listening yet (not ${micLabel}). It starts by itself when the radio's USB audio appears, or pick an input in Settings → Radio → Audio.`);
  let busy = false;
  const tryNow = async () => {
    if (cur !== o) { stop(); return; }
    if (busy) return;
    busy = true;
    try {
      const r = radioInputOf(await audioInputs());
      if (r) { stop(); infoLog?.(`Radio audio found: listening on ${r.label}`); await reopen(r.deviceId); }
    } catch (e) { log?.(`Opening the radio audio failed: ${(e as Error).message}`); }
    busy = false;
  };
  const onChange = () => void tryNow();
  const timer = setInterval(onChange, 5000);
  navigator.mediaDevices.addEventListener?.('devicechange', onChange);
  const stop = () => { clearInterval(timer); navigator.mediaDevices.removeEventListener?.('devicechange', onChange); if (radioWatch === stop) radioWatch = null; };
  radioWatch = stop;
}

async function open(deviceId: string): Promise<Open> {
  if (await wantNative(deviceId)) {
    try { return await openNative(deviceId); } catch (e) { const m = `Android audio didn't open (${(e as Error).message}); using the web audio instead`; audioNote(m); log?.(m); }
  }
  audioNote(`Audio opened (web engine): ${deviceId ? 'chosen input' : 'default input'}`);
  return openWeb(deviceId);
}

function close(o: Open) {
  if (o.kind === 'native') { void o.cap.stop(); o.analysers.clear(); return; }
  o.proc.disconnect();
  o.stream.getTracks().forEach((t) => t.stop());
  void o.ctx.close().catch(() => undefined);
}

const rateOf = (o: Open) => (o.kind === 'native' ? o.rate : o.ctx.sampleRate);

/**
 * Start listening to the radio audio. `tap` gets every block of samples. If the input is already open on
 * another device, it is reopened on this one only when `force` is set (e.g. the user picked a new device);
 * otherwise the open one is shared.
 */
export async function useRadioAudio(deviceId: string, tap: SampleTap | null, force = false): Promise<AudioUse> {
  if (opening) await opening.catch(() => undefined);
  if (cur && force && cur.deviceId !== deviceId) await reopen(deviceId);
  if (!cur) {
    opening = open(deviceId);
    try { cur = await opening; } finally { opening = null; }
  }
  const o = cur!;
  o.users++;
  if (tap) o.taps.add(tap);
  let released = false;
  return {
    get sampleRate() { return rateOf(cur ?? o); },
    get deviceRate() { const c = cur ?? o; return c.kind === 'native' ? c.rate : c.stream.getAudioTracks()[0]?.getSettings().sampleRate ?? 0; },
    get deviceId() { return (cur ?? o).deviceId; },
    get native() { return (cur ?? o).kind === 'native'; },
    createAnalyser(fftSize: number, smoothing: number): AnalyserLike {
      const c = cur ?? o;
      if (c.kind === 'native') {
        const a = new JsAnalyser(fftSize, smoothing);
        c.analysers.add(a);
        a.onDisconnect = () => c.analysers.delete(a);
        return a;
      }
      const a = c.ctx.createAnalyser();
      a.fftSize = fftSize;
      a.smoothingTimeConstant = smoothing;
      c.gate.connect(a);
      return a as unknown as AnalyserLike;
    },
    release() {
      if (released) return;
      released = true;
      const c = cur ?? o;
      if (tap) c.taps.delete(tap);
      c.users--;
      if (c.users <= 0 && cur === c) { close(c); cur = null; }
    },
  };
}

/** Reopen the shared input (another device, or a new sample rate), keeping every listener attached. */
export async function reopen(deviceId?: string, byHand = false): Promise<void> {
  if (byHand) { endTimes.length = 0; flapListener?.(null); }
  if (!cur) return;
  const old = cur;
  // Android has one native recorder: let go of the old recording before starting the new one.
  if (old.kind === 'native') close(old);
  lastReopenAt = Date.now();
  const next = await open(deviceId ?? old.deviceId);
  next.users = old.users;
  for (const t of old.taps) next.taps.add(t);
  cur = next;
  if (old.kind !== 'native') close(old);
  for (const f of reopenListeners) f();
}
/**
 * The system ended the input (the sound card went away: unplugged, the radio turned off, a virtual machine losing the
 * USB device). Watch for it to come back, by name (its id may change), and reopen on it: for two minutes, on each
 * device change and every 5 s.
 */
let watching: (() => void) | null = null;
/**
 * An input the system keeps cutting off (Jan 2027: the FT-710's sound card ended about 2 s after each opening, every
 * 3 s, while the Mac's default input was the built-in microphone; FT8 had no waterfall). Three ends in a minute is
 * "cut off over and over": say why if the default input is something else, and stop reopening after four (the
 * No audio bar's Reopen tries again once it's fixed). `defaultLabel`: the system default input's name, if known.
 */
export function inputFlapping(ends: number[], now: number, name: string, defaultLabel: string | null): { stop: boolean; message: string } | null {
  const recent = ends.filter((t) => now - t < 60_000);
  if (recent.length < 3) return null;
  const dflt = (defaultLabel ?? '').replace(/^(default|communications)\s*-\s*/i, '');
  const notDefault = !!dflt && dflt !== name;
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent ?? '');
  const message = notDefault
    ? `${name} keeps being cut off (${recent.length} times in a minute). It isn't the ${mac ? 'Mac' : 'computer'}'s default input (that's ${dflt}), and ${mac ? 'macOS' : 'the system'} has been seen doing this then: choose ${name} as the input in ${mac ? 'System Settings → Sound → Input' : 'the system sound settings'}, then Reopen.`
    : `${name} keeps being cut off (${recent.length} times in a minute): check the USB cable (straight to the computer, not through a hub) and the radio's power, then Reopen.`;
  return { stop: recent.length >= 4, message };
}
const endTimes: number[] = [];
let flapListener: ((message: string | null) => void) | null = null;
/** The input is being cut off over and over (message), or fine again (null). */
export function onInputFlapping(f: (message: string | null) => void) { flapListener = f; }
async function defaultInputLabel(): Promise<string | null> {
  try { return (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'audioinput' && d.deviceId === 'default')?.label ?? null; } catch { return null; }
}
function comeBack(label: string) {
  watching?.();
  const name = label.replace(/^(default|communications)\s*-\s*/i, '');
  endTimes.push(Date.now());
  while (endTimes.length > 10) endTimes.shift();
  const flapCheck = defaultInputLabel().then((d) => inputFlapping(endTimes, Date.now(), name, d));
  const until = Date.now() + 120_000;
  let busy = false;
  const tryNow = async () => {
    if (busy || !cur || cur.kind !== 'web') return;
    if (Date.now() > until) { stop(); log?.(`Radio audio didn't come back: ${name}`); return; }
    busy = true;
    try {
      const ins = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      const hit = ins.find((d) => d.label === name) ?? ins.find((d) => d.label.replace(/^(default|communications)\s*-\s*/i, '') === name);
      if (hit) { stop(); infoLog?.(`Radio audio is back: ${hit.label}`); await reopen(hit.deviceId); }
    } catch (e) { log?.(`Reopening the radio audio failed: ${errText(e)}`); }
    busy = false;
  };
  const onChange = () => void flapCheck.then((f) => { if (f) { flapListener?.(f.message); if (f.stop) { stop(); log?.(`Stopped reopening ${name}: ${f.message}`); return; } } void tryNow(); });
  const timer = setInterval(onChange, 5000);
  navigator.mediaDevices.addEventListener?.('devicechange', onChange);
  const stop = () => { clearInterval(timer); navigator.mediaDevices.removeEventListener?.('devicechange', onChange); watching = null; };
  watching = stop;
  log?.(`Radio audio went away (${name}): reconnecting when it's back`);
  setTimeout(onChange, 1500);
}
const reopenListeners = new Set<() => void>();
/** Called after the shared input reopens (users that built analysers on the old input rebuild them). */
/**
 * Watchdog: an input that had sound and then goes dead silent (exact zeros) or stops delivering audio for 6 s has
 * stalled without the system ending it (seen on a Mac after a session of keying the radio: the waterfall strip and CW
 * decoder stayed black until the input was opened again). Reopen it on the same device, at most 3 times in 5 minutes.
 */
let stallReopens: number[] = [];
/** Radios mute their USB receive audio while transmitting: no watchdog then, nor for 3 s after. */
let txUntil = 0;
export function noteHubTx(tx: boolean) { if (tx) txUntil = Infinity; else if (txUntil === Infinity) txUntil = Date.now() + 3000; }
let watchdog: ReturnType<typeof setInterval> | null = null;
/** "No audio": the input has delivered only silence (exact zeros) for a while, outside transmissions. */
let silentNow = false;
const healthListeners = new Set<(silent: boolean, device: string) => void>();
export function onAudioHealth(f: (silent: boolean, device: string) => void) { healthListeners.add(f); return () => healthListeners.delete(f); }
function setSilent(v: boolean, o: Open | null) {
  if (v === silentNow) return;
  silentNow = v;
  const label = o && o.kind === 'web' ? o.stream.getAudioTracks()[0]?.label ?? '' : '';
  for (const f of healthListeners) { try { f(v, label); } catch { /* a listener failed */ } }
}
function startWatchdog() {
  if (watchdog) return;
  watchdog = setInterval(() => {
    const o = cur;
    if (!o) { setSilent(false, null); clearInterval(watchdog!); watchdog = null; return; }
    if (o.kind !== 'web' || o.users === 0 || opening || watching || radioWatch) return; // gone / waiting: comeBack or waitForRadioInput reopens it
    if (Date.now() - lastReopenAt < 10_000) return; // just reopened (it came back, or another watchdog did it)
    const now = Date.now();
    if (now < txUntil) { o.lastSound = now; return; }
    const quiet = now - o.lastSound;
    setSilent(quiet >= (o.hadSound ? 6000 : 8000), o);
    if (quiet < 6000 || !o.hadSound) return; // lastSound is never later than lastCall, so this covers both
    stallReopens = stallReopens.filter((t) => now - t < 300_000);
    if (stallReopens.length >= 3) return;
    stallReopens.push(now);
    (infoLog ?? log)?.('Radio audio went silent: opening it again'); // a recovery step, not an error
    o.hadSound = false;
    void reopen(o.deviceId).catch((e) => log?.(`Reopening the radio audio failed: ${errText(e)}`));
  }, 2000);
}

export function onReopen(f: () => void) { reopenListeners.add(f); return () => reopenListeners.delete(f); }

/** For diagnostics: is the input open, on what, and how many users. */
/** An error as words, never empty (a device that went away rejects with an empty message). */
export const errText = (e: unknown) => (e as Error)?.message || (e as Error)?.name || String(e) || 'unknown error';
/** The radio's sound card went away (unplugged, the radio off): it's reopened by itself when it comes back. */
export const radioAudioGone = () => !!watching;
/** When the input was last reopened (by anyone): the silence watchdogs leave a fresh input alone for a moment. */
let lastReopenAt = 0;
export const sinceReopenMs = () => Date.now() - lastReopenAt;
export function hubState() {
  return cur ? { open: true, native: cur.kind === 'native', deviceId: cur.deviceId, rate: rateOf(cur), users: cur.users, taps: cur.taps.size } : { open: false };
}
