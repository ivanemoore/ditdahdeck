// CW by audio tone, for radios with no CW over CAT and no keying cable (the G90, the (tr)uSDX…).
// A clean sine, keyed with soft edges like a real keyer, played into the radio in USB / DATA-U while CAT PTT is on.
// An SSB transmitter fed one pure tone puts out one steady carrier, so on the air it is CW (J2A, which the FCC
// counts as CW). The radio stays in CW for receiving: for each message DitDahDeck switches it to the data mode with
// the dial `pitch` Hz below the CW frequency (so the carrier lands exactly where you were listening), transmits,
// and switches back.
import { keyPattern } from './cwkey';

/** One message as audio: the keying pattern (on/off ms) as a sine with raised-cosine edges (no key clicks). */
export function renderCwTone(pattern: number[], pitchHz: number, rate: number, edgeMs = 5, amp = 0.8, leadMs = 0): Float32Array {
  const total = leadMs + pattern.reduce((a, b) => a + b, 0) + edgeMs;
  const out = new Float32Array(Math.max(1, Math.ceil((total / 1000) * rate)));
  const edge = Math.max(1, Math.round((edgeMs / 1000) * rate));
  const w = (2 * Math.PI * pitchHz) / rate;
  let t = leadMs;
  for (let i = 0; i < pattern.length; i += 2) {
    const a = Math.round((t / 1000) * rate), n = Math.round((pattern[i] / 1000) * rate);
    for (let k = 0; k < n + edge && a + k < out.length; k++) {
      // Rise over the first `edge` samples, fall over `edge` samples after the element (so its length stays right).
      const env = k < edge ? 0.5 - 0.5 * Math.cos((Math.PI * k) / edge) : k >= n ? 0.5 + 0.5 * Math.cos((Math.PI * (k - n)) / edge) : 1;
      out[a + k] = amp * env * Math.sin(w * (a + k));
    }
    t += pattern[i] + (pattern[i + 1] ?? 0);
  }
  return out;
}

/** A steady tone with soft edges (Test key, tune). */
export const renderHoldTone = (ms: number, pitchHz: number, rate: number) => renderCwTone([ms], pitchHz, rate);

export interface ToneRadio {
  readonly state: { freqHz: number; mode: string };
  readonly caps: { modes: string[] };
  setMode(m: string): Promise<void>;
  setFreq(hz: number): Promise<void>;
  setPtt(on: boolean): Promise<void>;
}
export interface ToneDeps {
  radio(): ToneRadio | null;
  /** Play audio to the radio; resolves with a handle once it's playing, calls onEnd when it's done. */
  play(samples: Float32Array, rate: number, onEnd: () => void): Promise<{ stop(): void }>;
  /** The radio's data mode (the one FT8 uses: DATA-U, or USB on radios without one). */
  dataMode(): string;
  /** Tone pitch, Hz (DitDahDeck's CW pitch). */
  pitch(): number;
  /** Say something once (the compressor reminder). */
  note?(msg: string): void;
}

/** While a tone message is going out (the radio briefly in the data mode): per-mode power, band/mode presets and
 *  filter widths must not react to that mode change. */
let toneTxUntil = 0;
export const toneTxBusy = () => Date.now() < toneTxUntil;

/** Where to put the dial so a `pitch` Hz tone in USB lands on the CW frequency `cwHz`. */
export const toneDial = (cwHz: number, pitch: number) => cwHz - pitch;

/** The same interface as LineKeyer (send, hold, stop, close), keying with audio instead of a serial line. */
export class ToneKeyer {
  readonly label = 'audio tone';
  private busy: Promise<void> = Promise.resolve();
  private playing: { stop(): void } | null = null;
  private abort = false;
  private noted = false;
  /** PTT hang after a message, ms: a short gap before un-keying, like semi break-in. */
  hangMs = 150;
  /** Time for the radio to switch to transmit before the tone starts, ms. */
  leadMs = 80;
  constructor(private d: ToneDeps) {}

  send(text: string, wpm: number): Promise<void> {
    return this.queue(() => renderCwTone(keyPattern(text, wpm), this.d.pitch(), 48_000));
  }
  hold(ms: number): Promise<void> {
    return this.queue(() => renderHoldTone(ms, this.d.pitch(), 48_000));
  }
  stop() { this.abort = true; this.playing?.stop(); }
  async close() { this.stop(); await this.busy.catch(() => undefined); }

  private queue(make: () => Float32Array): Promise<void> {
    this.abort = false;
    const run = () => this.transmit(make());
    this.busy = this.busy.then(run, run);
    return this.busy;
  }

  private async transmit(samples: Float32Array) {
    const r = this.d.radio();
    if (!r || this.abort) return;
    if (!this.noted) { this.noted = true; this.d.note?.('CW by audio tone: turn the radio\'s compressor / speech processor off, and keep the audio level where ALC barely moves'); }
    const cwHz = r.state.freqHz, cwMode = r.state.mode;
    const fromCw = cwMode.startsWith('CW');
    const data = r.caps.modes.includes(this.d.dataMode()) ? this.d.dataMode() : 'USB';
    let keyed = false;
    toneTxUntil = Infinity;
    try {
      if (fromCw) { await r.setMode(data); await r.setFreq(toneDial(cwHz, this.d.pitch())); }
      if (this.abort) return;
      await r.setPtt(true); keyed = true;
      await new Promise((res) => setTimeout(res, this.leadMs));
      if (this.abort) return;
      await new Promise<void>((res) => { void this.d.play(samples, 48_000, () => res()).then((h) => { this.playing = h; if (this.abort) h.stop(); }, () => res()); });
      this.playing = null;
      if (!this.abort) await new Promise((res) => setTimeout(res, this.hangMs));
    } finally {
      if (keyed) await r.setPtt(false).catch(() => undefined);
      if (fromCw) { await r.setMode(cwMode).catch(() => undefined); await r.setFreq(cwHz).catch(() => undefined); }
      // A moment for the radio's next reading to show CW again before power and presets follow modes again.
      toneTxUntil = Date.now() + 1200;
    }
  }
}
