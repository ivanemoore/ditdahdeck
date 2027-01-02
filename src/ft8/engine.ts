import { makeContext } from '../audiorate';
import { onReopen, useRadioAudio, type AudioUse } from '../audiohub';
import type { AnalyserLike } from '../analyser';
import { nativeAudio, playNative, usbAudioInfo, type NativePlayback } from '../nativeaudio';
// FT8 audio engine: capture from the radio's sound card, decode each 15 s slot, transmit on schedule.
// Decoding uses ft8ts (TypeScript port of WSJT-X, GPL-3.0). Audio is resampled to 12 kHz, the rate the
// decoder is built for; transmit audio is generated at 12 kHz and played on the chosen output device.
import type { DecodedMessage, FT8DecoderPool, FT8History, HashCallBook } from '@e04/ft8ts';
import type { MskDecode } from '../digi/wsjt/msk144';
import type { Q65Decode } from '../digi/wsjt/q65';
// MSK144's and Q65's encoders (and Q65's WebAssembly codec) load the first time they transmit, not at start-up.
import { Q65_NSPS, q65StartS, type Q65Period } from '../digi/wsjt/q65modes';

// The FT8/FT4 library is loaded the first time it's needed (listening or sending on the Digital screen), so the
// app opens faster.
type Ft8Lib = typeof import('@e04/ft8ts');
let libP: Promise<Ft8Lib> | null = null;
export const ft8Lib = () => (libP ??= import('@e04/ft8ts'));

export const SLOT_MS = 15_000;
export type DigiMode = 'FT8' | 'FT4' | 'MSK144' | 'Q65';
/** MSK144 runs at 1500 Hz (its two tones are 1000 and 2000 Hz), as WSJT-X does; the decoder looks ±100 Hz around it. */
export const MSK_HZ = 1500;
const FT8_RATE = 12_000;
const NATIVE_RATE = 48_000;

/**
 * The FT8/FT4 transmit waveform at any sample rate. The encoder's symbol length is in samples (1920 FT8 / 576 FT4 at
 * 12 kHz) and doesn't follow sampleRate, so it's scaled here: otherwise 48 kHz audio played the whole message in a
 * quarter of the time (Android: 3 s of FT8, then PTT off).
 */
export function txWave(L: Pick<Ft8Lib, 'encodeFT8' | 'encodeFT4'>, mode: string, msg: string, rate: number, audioHz: number): Float32Array {
  const ft4 = mode === 'FT4';
  return (ft4 ? L.encodeFT4 : L.encodeFT8)(msg, { sampleRate: rate, samplesPerSymbol: Math.round((ft4 ? 576 : 1920) * rate / FT8_RATE), baseFrequency: audioHz });
}
// Decoding starts this far into the slot: FT8 signals end at ~13.1 s, FT4 at ~5.5 s.
// MSK144 is decoded in two parts (at 7.4 s and 14.3 s), since pings can come at any time in the period.
const DECODE_AT: Record<DigiMode, number> = { FT8: 13.4, FT4: 5.9, MSK144: 14.3, Q65: 0 }; // Q65: from its period (q65DecodeAt)
const MSK_FIRST_S = 7.4;
const TX_START_S = 0.5;       // FT8 transmissions start 0.5 s into the slot

/** Q65's wide spacings (15C is 1.7 kHz wide): move the transmit frequency down so the whole signal fits under 3 kHz. */
export function q65TxHz(audioHz: number, period: Q65Period, sub: number): number {
  const width = 65 * (12000 / Q65_NSPS[period]) * (1 << sub);
  return Math.max(200, Math.min(audioHz, Math.floor(2950 - width)));
}
export interface Ft8Decode extends DecodedMessage { slot: number }
export interface AudioDevice { id: string; label: string }

export async function listAudioDevices(): Promise<{ inputs: AudioDevice[]; outputs: AudioDevice[] }> {
  const all = await navigator.mediaDevices.enumerateDevices();
  const map = (k: MediaDeviceKind) => all.filter((d) => d.kind === k).map((d, i) => ({ id: d.deviceId, label: d.label || `${k === 'audioinput' ? 'Input' : 'Output'} ${i + 1}` }));
  return { inputs: map('audioinput'), outputs: map('audiooutput') };
}

/** Guess the radio's USB sound card. FT-710: "USB Audio CODEC"; G90 via an interface (Digirig etc.): "USB PnP Sound Device";
 *  QMX: "QMX…" or a generic USB audio name. The radio you're using decides which name wins when several are plugged in. */
export const guessRadioDevice = (list: AudioDevice[], rig = '') => {
  const order: RegExp[] = ['g90', 'trusdx', 'ft891', 'ft817', 'ft857', 'ft897', 'g106', 'x5105', 'ts480', 'kx2', 'kx3', 'k3'].includes(rig) ? [/digirig|usb pnp|pnp sound|c-media|usb audio device/i, /usb audio(?! codec)/i, /codec/i]
    : rig === 'qmx' ? [/qmx/i, /usb audio(?! codec)/i, /usb pnp|digirig/i, /codec/i]
    : rig === 'uvk5cec' ? [/all.?in.?one|aioc/i, /usb audio(?! codec)/i, /usb pnp|digirig|c-media/i, /codec/i]
    : [/usb audio codec|ft-?710|codec/i, /usb audio/i, /digirig|usb pnp/i];
  // Never a digital (S/PDIF, IEC958) or HDMI output: Linux offers a USB sound card's digital profile too, and the radio
  // doesn't take its audio from it.
  const ok = list.filter((d) => !/iec958|s\/?pdif|digital stereo|hdmi|displayport/i.test(d.label));
  for (const re of order) { const hit = ok.find((d) => re.test(d.label)); if (hit) return hit.id; }
  return undefined;
};

export class Ft8Engine {
  clockOffsetMs = 0;
  depth = 2;
  level = 0.3;
  running = false;
  onDecodes: ((slot: number, list: Ft8Decode[], partial?: boolean) => void) | null = null;
  onTick: ((slot: number, sec: number) => void) | null = null;
  onPtt: ((on: boolean) => void) | null = null;
  onTx: ((msg: string | null) => void) | null = null;
  /** A radio that makes the FT8 signal itself from the 79 tones (UV-K5 CEC): FT8 goes to it instead of to the sound
   *  card, at the start of the slot, and the radio keys itself. */
  toneTx: ((tones: number[], audioHz: number) => Promise<void>) | null = null;
  private toneUntil = 0;
  onError: ((msg: string) => void) | null = null;

  analyser: AnalyserLike | null = null;
  sampleRate = 48_000;
  private ring = new Float32Array(0);
  private written = 0;
  private lastChunkMs = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastDecoded = -1;
  private decoding = false;
  private pool: FT8DecoderPool | null = null;
  private poolBroken = false;
  private book: HashCallBook | null = null;
  /** Calls the decoder should recognise when they arrive as a hash (<K7STY>): mine and the station I'm working. */
  private known = new Set<string>();
  rememberCall(call: string | undefined) { const c = call?.trim().toUpperCase().replace(/^<|>$/g, ''); if (c && c.length >= 3 && !c.includes('.')) { this.known.add(c); this.book?.save(c); } }
  private history: FT8History | null = null;
  private outCtx: AudioContext | null = null;
  private outId = '';
  private txSrc: AudioBufferSourceNode | null = null;
  private txTimers: ReturnType<typeof setTimeout>[] = [];
  /** Finishes the pending transmit/test promise when it's halted, so callers never wait forever. */
  private txDone: ((completed: boolean) => void) | null = null;

  now() { return Date.now() + this.clockOffsetMs; }
  mode: DigiMode = 'FT8';
  /** Q65's period and tone spacing (0 = A … 4 = E), e.g. 30 and 0 for Q65-30A. */
  q65 = { period: 30 as Q65Period, sub: 0 };
  get slotMs() { return this.mode === 'FT4' ? 7_500 : this.mode === 'Q65' ? this.q65.period * 1000 : 15_000; }
  /** Q65: decode once the 85 symbols are in (plus a moment); the others at their fixed times. */
  get decodeAtS() { return this.mode === 'Q65' ? Math.min(this.q65.period - 0.5, q65StartS(this.q65.period) + 85 * Q65_NSPS[this.q65.period] / 12000 + 0.3) : DECODE_AT[this.mode]; }
  /** When a transmission starts in its slot. */
  get txStartS() { return this.mode === 'Q65' ? q65StartS(this.q65.period) : TX_START_S; }
  /** Seconds of audio kept (enough for a whole slot, Q65's long ones too). */
  private get ringS() { return Math.max(32, this.slotMs / 1000 + 4); }
  slotOf(t: number) { return Math.floor(t / this.slotMs) * this.slotMs; }
  isEven(slot: number) { return Math.floor(slot / this.slotMs) % 2 === 0; }

  /** The rate the audio device reports (0 if unknown); the decoder runs at sampleRate. */
  deviceRate = 0;

  /** The shared radio audio (see audiohub.ts) while listening. */
  private use: AudioUse | null = null;
  private offReopen: (() => void) | null = null;
  private readonly tap = (d: Float32Array, rate: number) => {
    if (rate !== this.sampleRate || this.ring.length < rate * this.ringS) { this.sampleRate = rate; this.ring = new Float32Array(Math.ceil(rate * this.ringS)); this.written = 0; }
    const n = this.ring.length;
    for (let i = 0; i < d.length; i++) this.ring[(this.written + i) % n] = d[i];
    this.written += d.length;
    this.lastChunkMs = this.now();
  };
  /** Analyser for the waterfall, on the shared input's current context. */
  private buildNodes() {
    const u = this.use!;
    try { this.analyser?.disconnect(); } catch { /* already gone */ }
    this.analyser = u.createAnalyser(8192, 0);
    this.deviceRate = u.deviceRate;
    this.sampleRate = u.sampleRate;
    this.ring = new Float32Array(Math.ceil(this.sampleRate * this.ringS));
    this.written = 0;
  }

  async start(inputId?: string) {
    void ft8Lib(); // start loading the decoder while the audio opens (it also packs messages for MSK144)
    this.stop();
    this.use = await useRadioAudio(inputId ?? '', this.tap);
    this.buildNodes();
    this.offReopen = onReopen(() => { if (this.use) this.buildNodes(); });
    this.running = true;
    this.lastDecoded = -1; // decode the current slot too if we started early enough in it
    this.timer = setInterval(() => this.tick(), 100);
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.haltTx();
    this.offReopen?.(); this.offReopen = null;
    try { this.analyser?.disconnect(); } catch { /* already gone */ }
    this.use?.release(); this.use = null;
    this.analyser = null;
  }

  private tick() {
    const t = this.now();
    const slot = this.slotOf(t);
    const sec = (t - slot) / 1000;
    this.onTick?.(slot, sec);
    if (this.mode === 'MSK144' && sec >= MSK_FIRST_S && sec < this.decodeAtS && this.mskFirst !== slot) void this.decodeMskFirst(slot);
    if (sec >= this.decodeAtS && sec < this.slotMs / 1000 && this.lastDecoded !== slot && !this.decoding) void this.decodeSlot(slot);
  }

  /** Audio captured since `fromMs`, as a Float32Array at the capture rate. */
  private capture(fromMs: number): Float32Array {
    const want = Math.round(((this.lastChunkMs - fromMs) / 1000) * this.sampleRate);
    const len = Math.max(0, Math.min(want, this.written, this.ring.length));
    const out = new Float32Array(len);
    const n = this.ring.length;
    const start = this.written - len;
    for (let i = 0; i < len; i++) out[i] = this.ring[(start + i) % n];
    return out;
  }

  /** Resample to 12 kHz with the browser's own resampler (anti-aliased). */
  private async to12k(x: Float32Array, rate: number): Promise<Float32Array> {
    if (rate === FT8_RATE) return x;
    const outLen = Math.ceil((x.length * FT8_RATE) / rate);
    const off = new OfflineAudioContext(1, outLen, FT8_RATE);
    const buf = off.createBuffer(1, x.length, rate);
    buf.getChannelData(0).set(x);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    return (await off.startRendering()).getChannelData(0);
  }

  // ---- MSK144: decoded in a worker, half a period at a time ----
  private mskWorker: Worker | null = null;
  private mskJob = 0;
  private mskFirst = -1;
  private mskEarly: Promise<MskDecode[]> | null = null;
  /** The period's audio from `fromS` to now, at 12 kHz and in WSJT-X's 16-bit units, through the MSK144 worker. */
  private async mskDecode(slot: number, fromS: number): Promise<MskDecode[]> {
    const raw = this.capture(slot + fromS * 1000);
    if (raw.length < this.sampleRate * 0.7) return [];
    const x = await this.to12k(raw, this.sampleRate);
    const startS = Math.max(fromS, (this.lastChunkMs - slot) / 1000 - raw.length / this.sampleRate);
    const samples = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) samples[i] = x[i] * 32767;
    if (!this.mskWorker) { const { default: W } = await import('../digi/msk144.worker.ts?worker&inline'); this.mskWorker = new W(); }
    const w = this.mskWorker!, id = ++this.mskJob;
    return new Promise<MskDecode[]>((resolve) => {
      const on = (e: MessageEvent<{ id: number; decodes?: MskDecode[]; error?: string }>) => {
        if (e.data.id !== id) return;
        w.removeEventListener('message', on);
        if (e.data.error) this.onError?.(`MSK144 decode: ${e.data.error}`);
        resolve(e.data.decodes ?? []);
      };
      w.addEventListener('message', on);
      w.postMessage({ id, slot, samples, t0: startS, rxHz: MSK_HZ, tol: 100, depth: Math.min(3, Math.max(1, this.depth)) as 1 | 2 | 3 }, [samples.buffer]);
    });
  }
  private decodeMskFirst(slot: number) {
    this.mskFirst = slot;
    this.mskEarly = this.mskDecode(slot, 0).catch(() => []);
  }
  private async decodeMskSlot(slot: number) {
    const early = this.mskFirst === slot && this.mskEarly ? await this.mskEarly : [];
    // The second half overlaps the first by one block, so a ping across the join isn't missed.
    const late = await this.mskDecode(slot, this.mskFirst === slot ? MSK_FIRST_S - 0.6 : 0);
    const seen = new Set<string>();
    const all = [...early, ...late].filter((d) => { if (seen.has(d.msg)) return false; seen.add(d.msg); return true; });
    this.onDecodes?.(slot, all.map((d) => ({ msg: d.msg, snr: d.snr, dt: d.t, freq: d.freq, sync: 0, slot } as Ft8Decode)));
  }

  // ---- Q65: the whole period, decoded in a worker (WSJT-X's codec as WebAssembly) ----
  private q65Worker: Worker | null = null;
  /** For Q65's AP decoding (MyCall, and the station you're working). */
  q65Calls = { mycall: '', hiscall: '' };
  /** Where to look for the Q65 signal you want first (the receive frequency) and how far around it. */
  q65Rx = { hz: 1000, tol: 100 };
  private async decodeQ65Slot(slot: number) {
    const raw = this.capture(slot);
    if (raw.length < this.sampleRate * (this.decodeAtS - 2)) { this.onDecodes?.(slot, [], true); return; }
    const x = await this.to12k(raw, this.sampleRate);
    const n = this.q65.period * FT8_RATE, samples = new Float32Array(n);
    const startS = Math.max(0, (this.lastChunkMs - slot) / 1000 - raw.length / this.sampleRate);
    const at = Math.min(n, Math.round(startS * FT8_RATE));
    for (let i = 0; i < x.length && at + i < n; i++) samples[at + i] = x[i] * 32767;
    if (!this.q65Worker) { const { default: W } = await import('../digi/q65.worker.ts?worker&inline'); this.q65Worker = new W(); }
    const w = this.q65Worker!, id = ++this.mskJob;
    const list = await new Promise<Q65Decode[]>((resolve) => {
      const on = (e: MessageEvent<{ id: number; decodes?: Q65Decode[]; error?: string }>) => {
        if (e.data.id !== id) return;
        w.removeEventListener('message', on);
        if (e.data.error) this.onError?.(`Q65 decode: ${e.data.error}`);
        resolve(e.data.decodes ?? []);
      };
      w.addEventListener('message', on);
      w.postMessage({ id, samples, opts: { period: this.q65.period, sub: this.q65.sub, rxHz: this.q65Rx.hz, tol: this.q65Rx.tol, depth: this.q65.period <= 15 ? 1 : Math.min(3, Math.max(1, this.depth)), mycall: this.q65Calls.mycall, hiscall: this.q65Calls.hiscall } }, [samples.buffer]);
    });
    this.onDecodes?.(slot, list.map((d) => ({ msg: d.msg, snr: d.snr, dt: d.dt, freq: d.freq, sync: 0, slot, ...(d.ap ? { ap: d.ap } : {}) } as Ft8Decode)));
  }

  private async decodeSlot(slot: number) {
    this.decoding = true;
    this.lastDecoded = slot;
    if (this.mode === 'Q65') { try { await this.decodeQ65Slot(slot); } catch (e) { this.onError?.(`Decode failed: ${(e as Error).message}`); } finally { this.decoding = false; } return; }
    if (this.mode === 'MSK144') { try { await this.decodeMskSlot(slot); } catch (e) { this.onError?.(`Decode failed: ${(e as Error).message}`); } finally { this.decoding = false; } return; }
    try {
      const raw = this.capture(slot);
      // Started part-way through the slot: too little audio to decode. Still report, so the UI can say so.
      const mode = this.mode;
      if (raw.length < this.sampleRate * (mode === 'FT4' ? 4.5 : 11)) { this.onDecodes?.(slot, [], true); return; }
      const x = await this.to12k(raw, this.sampleRate);
      const samples = new Float32Array((FT8_RATE * this.slotMs) / 1000);
      // The captured audio ends at lastChunkMs; place it at its true position within the slot.
      const startS = Math.max(0, (this.lastChunkMs - slot) / 1000 - raw.length / this.sampleRate);
      const at = Math.min(samples.length, Math.round(startS * FT8_RATE));
      samples.set(x.subarray(0, samples.length - at), at);
      const L = await ft8Lib();
      if (!this.book) { this.book = new L.HashCallBook(); for (const c of this.known) this.book.save(c); }
      this.history ??= new L.FT8History();
      const opts = { sampleRate: FT8_RATE, depth: this.depth, hashCallBook: this.book, history: this.history, slotStart: slot };
      let list: DecodedMessage[];
      if (mode === 'FT4') list = L.decodeFT4(samples, { sampleRate: FT8_RATE, depth: this.depth, hashCallBook: this.book });
      else if (!this.poolBroken) {
        try {
          this.pool ??= new L.FT8DecoderPool();
          // A worker that can't start (e.g. file:// pages) may never answer: give it 10 s.
          list = await Promise.race([
            this.pool.decode(samples, opts),
            new Promise<never>((_, rej) => setTimeout(() => rej(new Error('worker timeout')), 10_000)),
          ]);
        } catch (e) {
          this.poolBroken = true;
          this.pool?.terminate(); // e.g. workers unavailable: decode on this thread from now on
          this.onError?.(`Decoder workers unavailable (${(e as Error).message}); decoding on the main thread`);
          list = L.decodeFT8(samples, opts);
        }
      } else list = L.decodeFT8(samples, opts);
      this.onDecodes?.(slot, list.map((d) => ({ ...d, snr: Math.round(d.snr), slot })));
    } catch (e) {
      this.onError?.(`Decode failed: ${(e as Error).message}`);
    } finally {
      this.decoding = false;
    }
  }

  // ---------------- Transmit ----------------
  async setOutput(id: string) {
    this.outId = id;
    if (this.outCtx && 'setSinkId' in this.outCtx) {
      try { await (this.outCtx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(id); } catch (e) { this.onError?.(`Can't select output: ${(e as Error).message}`); }
    }
  }

  private async out(): Promise<AudioContext> {
    if (!this.outCtx) {
      this.outCtx = makeContext();
      if (this.outId) await this.setOutput(this.outId);
    }
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
    if (this.outCtx.state === 'suspended') await this.outCtx.resume();
    return this.outCtx;
  }

  /** Schedule `msg` at `audioHz` for the slot starting at `slot` (ms). Resolves true when it was sent, false if halted. */
  async transmit(msg: string, audioHz: number, slot: number): Promise<boolean> {
    this.haltTx();
    if (this.toneTx) return this.transmitTones(msg, audioHz, slot);
    const L = await ft8Lib();
    const make = async (rate: number) => {
      if (this.mode === 'MSK144') {
        // MSK144: the 72 ms frame over and over for the whole period (14.2 s of a 15 s one), at 1500 Hz.
        const { msk144Wave } = await import('../digi/wsjt/msk144');
        const w = msk144Wave(msg, 14.2, rate, MSK_HZ); if (!w) throw new Error(`MSK144 can't send "${msg}"`); return w;
      }
      if (this.mode !== 'Q65') return txWave(L, this.mode, msg, rate, audioHz);
      const { q65Wave } = await import('../digi/wsjt/q65');
      const w = await q65Wave(msg, this.q65.period, this.q65.sub, rate, q65TxHz(audioHz, this.q65.period, this.q65.sub));
      if (!w) throw new Error(`Q65 can't send "${msg}"`);
      return w;
    };
    // Android: at 48 kHz, the USB sound card's own rate (no resampling on the way to the radio).
    if (await this.useNativeOut()) return this.transmitNative(msg, await make(NATIVE_RATE), slot);
    const wave = await make(FT8_RATE);
    const ctx = await this.out();
    const buf = ctx.createBuffer(1, wave.length, FT8_RATE);
    buf.getChannelData(0).set(wave);
    const startAt = slot + this.txStartS * 1000;          // epoch ms (corrected clock)
    const lateS = Math.max(0, (this.now() - startAt) / 1000);
    if (lateS > (this.mode === 'FT4' ? 1 : 2)) throw new Error('Too late to transmit in this slot');
    const ts = ctx.getOutputTimestamp();
    const perfNow = performance.now();
    const ctxNow = ts.contextTime !== undefined && ts.performanceTime ? ts.contextTime + (perfNow - ts.performanceTime) / 1000 : ctx.currentTime;
    const when = Math.max(ctx.currentTime + 0.05, ctxNow + (startAt - this.now()) / 1000);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = this.level;
    src.connect(g).connect(ctx.destination);
    const durS = wave.length / FT8_RATE - lateS;
    const leadMs = Math.max(0, (when - ctx.currentTime) * 1000);
    this.txSrc = src;
    // Key the radio ~200 ms before audio, unkey ~150 ms after it ends.
    this.txTimers.push(setTimeout(() => { this.onPtt?.(true); this.onTx?.(msg); }, Math.max(0, leadMs - 200)));
    src.start(when, lateS);
    return new Promise<boolean>((resolve) => {
      this.txDone = resolve;
      const end = setTimeout(() => { this.onPtt?.(false); this.onTx?.(null); this.txSrc = null; this.txDone = null; this.idleOut(); resolve(true); }, leadMs + durS * 1000 + 150);
      this.txTimers.push(end);
      src.onended = () => undefined;
    });
  }

  // ---- Radios that make FT8 from its tones (UV-K5 CEC) ----
  private async transmitTones(msg: string, audioHz: number, slot: number): Promise<boolean> {
    if (this.mode !== 'FT8') throw new Error(`This radio transmits FT8 only (not ${this.mode})`);
    const { ft8Tones } = await import('../digi/wsjt/ft8tones');
    const tones = ft8Tones(msg);
    if (!tones) throw new Error(`FT8 can't send "${msg}"`);
    const startAt = slot + this.txStartS * 1000;
    // The radio always sends all 79 tones (12.64 s) from when it gets them: up to 1.8 s late still ends inside the slot
    // (0.5 + 1.8 + 12.64 < 15 s).
    if (this.now() - startAt > 1800) throw new Error('Too late to transmit in this slot');
    const lead = Math.max(0, startAt - this.now());
    const send = this.toneTx!;
    return new Promise<boolean>((resolve) => {
      this.txDone = resolve;
      this.txTimers.push(setTimeout(() => {
        this.toneUntil = Date.now() + 79 * 160;
        this.onTx?.(msg);
        void send(tones, audioHz).catch((e) => { this.toneUntil = 0; this.onError?.(`Transmit: ${(e as Error).message}`); this.onTx?.(null); this.txDone = null; resolve(false); });
      }, lead));
      this.txTimers.push(setTimeout(() => { this.onTx?.(null); this.txDone = null; resolve(true); }, lead + 79 * 160 + 250));
    });
  }
  /** A tone transmission the radio is still sending (it can't be stopped from here). */
  get toneSending() { return Date.now() < this.toneUntil; }

  // ---- Android: transmit audio through Android's own audio system, straight to the radio's USB sound card ----
  private nativePb: NativePlayback | null = null;
  private nativeKeyed = false;
  private noUsbNoted = false;
  private async useNativeOut() {
    if (!nativeAudio()) return false;
    const info = await usbAudioInfo();
    if (info?.usbOut) { this.noUsbNoted = false; return true; }
    if (!this.noUsbNoted) { this.noUsbNoted = true; this.onError?.('No USB sound card output found: transmit audio goes to the phone\'s default output (a Bluetooth headset, if one is connected), not the radio'); }
    return false;
  }
  private transmitNative(msg: string, wave: Float32Array, slot: number): Promise<boolean> {
    const startAt = slot + this.txStartS * 1000;
    const lateS = Math.max(0, (this.now() - startAt) / 1000);
    if (lateS > (this.mode === 'FT4' ? 1 : 2)) return Promise.reject(new Error('Too late to transmit in this slot'));
    const samples = wave.subarray(Math.round(lateS * NATIVE_RATE));
    const leadMs = Math.max(0, startAt - this.now());
    return new Promise<boolean>((resolve) => {
      this.txDone = resolve;
      // Key the radio ~200 ms before the audio, unkey ~150 ms after it ends. The audio is handed over ~60 ms early
      // (Android's output takes about that long to start).
      this.txTimers.push(setTimeout(() => { this.nativeKeyed = true; this.onPtt?.(true); this.onTx?.(msg); }, Math.max(0, leadMs - 200)));
      this.txTimers.push(setTimeout(() => void this.playNow(samples, NATIVE_RATE, resolve), Math.max(0, leadMs - 60)));
    });
  }
  private async playNow(samples: Float32Array, rate: number, resolve: (ok: boolean) => void) {
    try {
      const pb = await playNative(samples, rate, this.level);
      this.nativePb = pb;
      const ok = await pb.done;
      if (this.nativePb !== pb) return; // halted meanwhile
      this.nativePb = null;
      this.txTimers.push(setTimeout(() => { this.nativeKeyed = false; this.onPtt?.(false); this.onTx?.(null); this.txDone = null; resolve(ok); }, 150));
    } catch (e) {
      this.onError?.(`Transmit audio: ${(e as Error).message}`);
      this.nativeKeyed = false; this.onPtt?.(false); this.onTx?.(null); this.txDone = null; resolve(false);
    }
  }

  /** A steady tone at `audioHz` for `seconds`, with PTT: for checking audio level, power and RF feedback. */
  async testTone(audioHz: number, seconds: number): Promise<void> {
    this.haltTx();
    if (await this.useNativeOut()) {
      const rate = 48000, n = Math.round(rate * seconds), tone = new Float32Array(n);
      for (let i = 0; i < n; i++) tone[i] = Math.sin((2 * Math.PI * audioHz * i) / rate) * Math.min(1, i / 480, (n - i) / 480);
      this.nativeKeyed = true;
      this.onPtt?.(true);
      this.onTx?.(`Test tone ${audioHz} Hz`);
      await new Promise<void>((resolve) => {
        this.txDone = () => resolve();
        this.txTimers.push(setTimeout(() => void this.playNow(tone, rate, () => resolve()), 200));
      });
      return;
    }
    const ctx = await this.out();
    const osc = ctx.createOscillator();
    osc.frequency.value = audioHz;
    const g = ctx.createGain();
    g.gain.value = this.level;
    osc.connect(g).connect(ctx.destination);
    this.onPtt?.(true);
    this.onTx?.(`Test tone ${audioHz} Hz`);
    await new Promise((r) => setTimeout(r, 200));
    osc.start();
    await new Promise<void>((resolve) => {
      this.txDone = () => resolve();
      const t = setTimeout(() => { try { osc.stop(); } catch { /* */ } this.onPtt?.(false); this.onTx?.(null); this.txDone = null; this.idleOut(); resolve(); }, seconds * 1000);
      this.txTimers.push(t);
      this.txSrc = osc as unknown as AudioBufferSourceNode;
    });
  }

  haltTx() {
    if (this.toneSending) { this.onError?.('The radio finishes the transmission it has started (it can\'t be stopped from the computer)'); this.toneUntil = 0; this.onTx?.(null); }
    this.txTimers.forEach(clearTimeout);
    this.txTimers = [];
    if (this.txSrc) { try { this.txSrc.stop(); } catch { /* not started */ } this.txSrc = null; this.onPtt?.(false); this.onTx?.(null); }
    if (this.nativePb || this.nativeKeyed) { this.nativePb?.stop(); this.nativePb = null; this.nativeKeyed = false; this.onPtt?.(false); this.onTx?.(null); }
    this.idleOut();
    const done = this.txDone;
    this.txDone = null;
    done?.(false); // a pending transmit/test resolves (not sent) instead of hanging
    this.idleOut();
  }

  /** Android: stop the transmit audio stream between transmissions (it goes to the radio's USB sound card, and a
   *  stream left running there made the radio drop off USB). It starts again for the next transmission. */
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Pause the output to the radio a second after transmitting. An idle context still streams silence to the radio's
   * USB sound card nonstop: on Android that made the FT-710 drop off USB, and in a Windows VM it stopped the radio's
   * receive audio after the first transmission (WSJT-X doesn't keep that stream going). Resumed for the next one.
   */
  private idleOut() {
    if (!this.outCtx) return;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { this.idleTimer = null; if (!this.txSrc && this.outCtx?.state === 'running') void this.outCtx.suspend().catch(() => undefined); }, 1000);
  }

  /** Median DT of recent decodes: a clock-error estimate (positive = our clock is ahead of the other stations'). */
  static medianDt(list: { dt: number }[]): number | null {
    if (list.length < 3) return null;
    const s = list.map((d) => d.dt).sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }
}
