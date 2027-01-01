// Recording QSO audio (Jan 2027): while it's on and you're on SSB or CW, the radio's receive audio runs through a
// ring buffer holding the last couple of minutes (8 kHz, 16-bit mono: 16 kB a second). Logging an SSB, CW, AM or FM
// QSO keeps the last 30, 60 or 120 seconds with it, as a WAV file in this device's storage (IndexedDB), oldest deleted
// past the size limit. Only what comes from the radio: your own voice is in it only if the radio monitors it.
// No DOM here (the player and settings are in the logbook pane).
import { idbGet, idbPut } from './store';

export const RING_RATE = 8000;
export interface QsoAudioSettings { on: boolean; seconds: 30 | 60 | 120; maxMb: number }
export const defaultQsoAudio = (): QsoAudioSettings => ({ on: false, seconds: 60, maxMb: 250 });
/** The modes a recording is kept for (voice and Morse, not the digital modes). */
export const RECORDED_MODES = new Set(['SSB', 'CW', 'AM', 'FM']);

/** The last `seconds` of audio, resampled to 8 kHz (a plain average over each output sample: fine for speech and CW). */
export class AudioRing {
  private buf: Int16Array;
  private pos = 0;
  private filled = 0;
  private acc = 0;
  private accN = 0;
  private frac = 0;
  constructor(readonly seconds: number) { this.buf = new Int16Array(seconds * RING_RATE); }
  push(d: Float32Array, rate: number) {
    const step = rate / RING_RATE;
    for (let i = 0; i < d.length; i++) {
      this.acc += d[i]; this.accN++; this.frac += 1;
      if (this.frac >= step) {
        this.frac -= step;
        const v = Math.max(-1, Math.min(1, this.acc / this.accN));
        this.buf[this.pos] = Math.round(v * 32767);
        this.pos = (this.pos + 1) % this.buf.length;
        this.filled = Math.min(this.buf.length, this.filled + 1);
        this.acc = 0; this.accN = 0;
      }
    }
  }
  /** Seconds held so far. */
  get heldSeconds() { return this.filled / RING_RATE; }
  /** The last `sec` seconds (or all held), oldest first. */
  take(sec: number): Int16Array {
    const n = Math.min(this.filled, Math.round(sec * RING_RATE));
    const out = new Int16Array(n);
    const start = (this.pos - n + this.buf.length) % this.buf.length;
    for (let i = 0; i < n; i++) out[i] = this.buf[(start + i) % this.buf.length];
    return out;
  }
  clear() { this.pos = 0; this.filled = 0; this.acc = 0; this.accN = 0; this.frac = 0; }
}

/** A 16-bit mono PCM WAV file. */
export function wavFile(samples: Int16Array, rate = RING_RATE): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, samples[i], true);
  return out;
}

// ---- Storage: one key per recording, and an index (id, when, bytes) to find and trim them. ----
const KEY = (id: string) => `ditdahdeck.qsoaudio.${id}`;
const INDEX = 'ditdahdeck.qsoaudio.index';
export interface AudioEntry { id: string; at: string; bytes: number }
let index: AudioEntry[] | null = null;

export async function loadIndex(): Promise<AudioEntry[]> {
  index ??= (await idbGet<AudioEntry[]>(INDEX).catch(() => undefined)) ?? [];
  return index;
}
/** Recordings over the limit, oldest first, that make room for `incoming` more bytes. */
export function overLimit(list: AudioEntry[], maxBytes: number, incoming = 0): AudioEntry[] {
  const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at));
  let total = sorted.reduce((n, e) => n + e.bytes, 0) + incoming;
  const out: AudioEntry[] = [];
  for (const e of sorted) { if (total <= maxBytes) break; out.push(e); total -= e.bytes; }
  return out;
}
/** Keep a recording for a QSO (replacing any it had), trimming the oldest past the limit. */
export async function saveRecording(id: string, wav: Uint8Array, maxMb: number, at = new Date().toISOString()): Promise<void> {
  const list = (await loadIndex()).filter((e) => e.id !== id);
  for (const e of overLimit(list, maxMb * 1024 * 1024, wav.length)) { await idbPut(KEY(e.id), undefined); list.splice(list.indexOf(e), 1); }
  await idbPut(KEY(id), wav);
  list.push({ id, at, bytes: wav.length });
  index = list;
  await idbPut(INDEX, list);
}
export async function getRecording(id: string): Promise<Uint8Array | null> { return (await idbGet<Uint8Array>(KEY(id)).catch(() => undefined)) ?? null; }
export const hasRecording = (id: string) => !!index?.some((e) => e.id === id);
/** Delete recordings (their QSOs were deleted). */
export async function deleteRecordings(ids: string[]): Promise<void> {
  const list = await loadIndex();
  const gone = new Set(ids.filter((id) => list.some((e) => e.id === id)));
  if (!gone.size) return;
  for (const id of gone) await idbPut(KEY(id), undefined);
  index = list.filter((e) => !gone.has(e.id));
  await idbPut(INDEX, index);
}
export async function recordingsSize(): Promise<{ count: number; bytes: number }> {
  const list = await loadIndex();
  return { count: list.length, bytes: list.reduce((n, e) => n + e.bytes, 0) };
}
