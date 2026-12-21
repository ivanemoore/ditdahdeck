// One radio audio input, shared. The FT8 engine, the waterfall strip and the CW decoder all listen to the same
// stream instead of each opening the sound card: less work for the phone or computer, and only one USB audio
// stream for the radio's interface to keep up with.
import { openRadioInput } from './audiorate';

export type SampleTap = (d: Float32Array, rate: number) => void;

export interface AudioUse {
  readonly ctx: AudioContext;
  readonly source: MediaStreamAudioSourceNode;
  readonly sampleRate: number;
  /** The rate the device itself reports (0 if unknown). */
  readonly deviceRate: number;
  /** The device actually open (may differ from the one asked for if another user opened it first). */
  readonly deviceId: string;
  /** Stop listening; the input closes when the last user lets go. */
  release(): void;
}

interface Open {
  deviceId: string;
  ctx: AudioContext;
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  proc: ScriptProcessorNode;
  taps: Set<SampleTap>;
  users: number;
}

let cur: Open | null = null;
let opening: Promise<Open> | null = null;
let log: ((m: string) => void) | null = null;
export function setHubLog(f: (m: string) => void) { log = f; }

async function open(deviceId: string): Promise<Open> {
  const a = await openRadioInput(deviceId || undefined);
  const source = a.ctx.createMediaStreamSource(a.stream);
  const proc = a.ctx.createScriptProcessor(2048, 1, 1);
  const taps = new Set<SampleTap>();
  proc.onaudioprocess = (e) => {
    const d = e.inputBuffer.getChannelData(0), r = a.ctx.sampleRate;
    for (const t of taps) { try { t(d, r); } catch (err) { log?.(`Audio listener failed: ${(err as Error).message}`); } }
  };
  const mute = a.ctx.createGain();
  mute.gain.value = 0;
  source.connect(proc).connect(mute).connect(a.ctx.destination);
  if (a.ctx.state === 'suspended') await a.ctx.resume();
  return { deviceId, ctx: a.ctx, stream: a.stream, source, proc, taps, users: 0 };
}

function close(o: Open) {
  o.proc.disconnect();
  o.stream.getTracks().forEach((t) => t.stop());
  void o.ctx.close().catch(() => undefined);
}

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
    get ctx() { return (cur ?? o).ctx; },
    get source() { return (cur ?? o).source; },
    get sampleRate() { return (cur ?? o).ctx.sampleRate; },
    get deviceRate() { return (cur ?? o).stream.getAudioTracks()[0]?.getSettings().sampleRate ?? 0; },
    get deviceId() { return (cur ?? o).deviceId; },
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
export async function reopen(deviceId?: string): Promise<void> {
  if (!cur) return;
  const old = cur;
  const next = await open(deviceId ?? old.deviceId);
  next.users = old.users;
  for (const t of old.taps) next.taps.add(t);
  cur = next;
  close(old);
  for (const f of reopenListeners) f();
}
const reopenListeners = new Set<() => void>();
/** Called after the shared input reopens (users that built nodes on the old context rebuild them). */
export function onReopen(f: () => void) { reopenListeners.add(f); return () => reopenListeners.delete(f); }

/** For diagnostics: is the input open, on what, and how many users. */
export function hubState() {
  return cur ? { open: true, deviceId: cur.deviceId, rate: cur.ctx.sampleRate, users: cur.users, taps: cur.taps.size } : { open: false };
}
