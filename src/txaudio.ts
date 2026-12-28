// Playing audio to the radio for transmitting: the radio's USB sound card output (Settings → Radio → Audio, "Audio to radio"), at the
// TX level. On Android with the radio's USB sound card, Android's own audio straight to it (nativeaudio.ts).
import { nativeAudio, playNative, usbAudioInfo } from './nativeaudio';

/** Play `samples`; `startAt` (epoch ms): start exactly then; late by under 2 s, the start is cut to keep in step. */
export async function playToRadio(samples: Float32Array, rate: number, output: string, level: number, onEnd: () => void, startAt?: number, clock: () => number = Date.now): Promise<{ stop(): void }> {
  if (nativeAudio() && (await usbAudioInfo())?.usbOut) {
    const pb = await playNative(samples, rate, level);
    void pb.done.then(() => onEnd());
    return { stop: () => pb.stop() };
  }
  const ctx = new AudioContext({ sampleRate: rate });
  if (output && 'setSinkId' in ctx) await (ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(output).catch(() => undefined);
  if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
  let when = 0;
  if (startAt !== undefined) {
    const lead = (startAt - clock()) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0);
    if (lead >= 0) when = ctx.currentTime + lead;
    else if (lead > -2) samples = samples.subarray(Math.min(samples.length, Math.round(-lead * rate)));
  }
  const buf = ctx.createBuffer(1, Math.max(1, samples.length), rate);
  buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain(); g.gain.value = level;
  src.connect(g).connect(ctx.destination);
  src.onended = () => { void ctx.close(); onEnd(); };
  src.start(when);
  return { stop: () => { try { src.stop(); } catch { /* ended */ } } };
}
