// Voice keyer clips: record a message from the microphone, play it into the radio with PTT keyed over CAT.
// (For radios with their own voice memories, like the FT-710's DVS, DitDahDeck plays those instead.)
import { idbGet, idbPut } from './store';
import { nativeAudio, playNative, usbAudioInfo, type NativePlayback } from './nativeaudio';

const key = (n: number) => `voice.clip${n}`;
export const loadClip = (n: number) => idbGet<Blob>(key(n));
export const saveClip = (n: number, b: Blob | undefined) => idbPut(key(n), b);

let rec: { mr: MediaRecorder; stream: MediaStream; chunks: Blob[]; done: Promise<Blob> } | null = null;

export async function startRecording(inputId?: string): Promise<void> {
  if (rec) return;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: inputId ? { exact: inputId } : undefined, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  const mr = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  const done = new Promise<Blob>((resolve) => {
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => resolve(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
  });
  mr.start();
  rec = { mr, stream, chunks, done };
  setTimeout(() => { if (rec?.mr === mr) void stopRecording(); }, 30_000); // 30 s cap
}
export const isRecording = () => !!rec;
export async function stopRecording(): Promise<Blob | null> {
  if (!rec) return null;
  const r = rec;
  rec = null;
  r.mr.stop();
  r.stream.getTracks().forEach((t) => t.stop());
  return r.done;
}

let playing: { ctx: AudioContext; src: AudioBufferSourceNode } | null = null;
let nativePlaying: NativePlayback | null = null;
/** Play a clip on an output device. Resolves with its length once playback has started. */
export async function playClip(blob: Blob, outputId: string, level: number, onEnd: () => void): Promise<number> {
  stopClip();
  // Android with a USB sound card: decode the clip and play it straight to the radio through Android's own audio.
  if (nativeAudio() && (await usbAudioInfo())?.usbOut) {
    const dec = new OfflineAudioContext(1, 1, 48000);
    const buf = await dec.decodeAudioData(await blob.arrayBuffer());
    const rate = 48000;
    // Mono at 48 kHz (decodeAudioData resamples to the context's rate).
    const mono = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < mono.length; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const pb = await playNative(mono, rate, level);
    nativePlaying = pb;
    void pb.done.then(() => { if (nativePlaying === pb) { nativePlaying = null; onEnd(); } });
    return mono.length / rate;
  }
  const ctx = new AudioContext();
  if (outputId && 'setSinkId' in ctx) await (ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(outputId).catch(() => undefined);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = level;
  src.connect(g).connect(ctx.destination);
  src.onended = () => { if (playing?.src === src) { playing = null; void ctx.close(); onEnd(); } };
  playing = { ctx, src };
  src.start();
  return buf.duration;
}
export function stopClip() {
  if (nativePlaying) { const n = nativePlaying; nativePlaying = null; n.stop(); }
  if (!playing) return;
  const p = playing;
  playing = null;
  try { p.src.stop(); } catch { /* already stopped */ }
  void p.ctx.close();
}
