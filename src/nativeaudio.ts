// Android: the radio's USB sound card through Android's own audio system (RigAudioPlugin.java) instead of Web Audio.
// Web Audio keeps a sound output running to the USB sound card even while only listening, and the FT-710 dropped off
// the phone's USB every ~20 s with that. Native audio sends to the radio only while transmitting.

type Plugin = {
  info(): Promise<{ usbIn: boolean; usbOut: boolean; name: string; permission: boolean }>;
  start(o: { rate: number }): Promise<{ id?: number; rate: number; device: string; source: string }>;
  stop(o?: { id?: number }): Promise<void>;
  play(o: { data: string; rate: number }): Promise<{ device: string; volume?: string; routed?: string }>;
  stopPlay(): Promise<void>;
  usbMixer(o: { set: boolean; level?: number }): Promise<{ device: string; lines: string[] }>;
  list?(): Promise<{ cards: { address: string; name: string }[] }>;
  choose?(o: { address: string; name: string }): Promise<void>;
  addListener(ev: string, fn: (e: any) => void): Promise<{ remove(): void }>;
};
const plugin = (): Plugin | null => {
  const w = typeof window !== 'undefined' ? window : undefined;
  if (!w?.Capacitor?.isNativePlatform?.() || w.Capacitor.getPlatform() !== 'android') return null;
  const p = w.Capacitor.Plugins?.RigAudio as Plugin | undefined;
  return p?.start ? p : null;
};

let nlog: ((dir: 'info' | 'err', m: string) => void) | null = null;
export function setNativeAudioLog(f: typeof nlog) { nlog = f; }
let lastOut = '';
/** Recent audio notes, kept for the diagnostics (the CAT log scrolls them away). */
export const audioNotes: string[] = [];
export function audioNote(m: string) { audioNotes.push(`${new Date().toISOString().slice(11, 19)} ${m}`); if (audioNotes.length > 30) audioNotes.shift(); }

/** Native radio audio is available (the Android app, with a build that has it). */
export const nativeAudio = () => !!plugin();

/** Is a USB sound card plugged in (and may the app record)? */
export async function usbAudioInfo() {
  const p = plugin();
  if (!p) return null;
  try { return await p.info(); } catch { return null; }
}

function b64ToInt16(s: string): Int16Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Int16Array(u.buffer, 0, u.length >> 1);
}
function int16ToB64(x: Int16Array): string {
  const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export interface NativeCapture { rate: number; device: string; source: string; stop(): Promise<void> }

/** Listen to the USB sound card; `onSamples` gets mono float blocks. `onEnded` if the card goes away. */
export async function startNativeCapture(onSamples: (d: Float32Array, rate: number) => void, onEnded: (reason: string) => void, rate = 48000): Promise<NativeCapture> {
  const p = plugin();
  if (!p) throw new Error('no-native');
  let r = rate;
  const subs = [
    await p.addListener('audio', (e: { data: string }) => {
      const pcm = b64ToInt16(e.data);
      const f = new Float32Array(pcm.length);
      for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
      onSamples(f, r);
    }),
    await p.addListener('audioEnded', (e: { reason?: string }) => onEnded(e?.reason ?? 'stopped')),
  ];
  try {
    const res = await p.start({ rate });
    r = res.rate;
    return {
      rate: res.rate, device: res.device, source: res.source,
      // Stop only this recording: a newer one (after a reopen) keeps going.
      async stop() { subs.forEach((s) => s.remove()); await p.stop(res.id !== undefined ? { id: res.id } : undefined).catch(() => undefined); },
    };
  } catch (e) {
    subs.forEach((s) => s.remove());
    throw e;
  }
}

/** Float samples → 16-bit, scaled by `level` (0–1). */
function toPcm(samples: Float32Array, level: number): Int16Array {
  const out = new Int16Array(samples.length);
  const g = Math.max(0, Math.min(1, level)) * 32767;
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * g)));
  return out;
}

export interface NativePlayback { done: Promise<boolean>; stop(): void }

/** Play on the USB sound card (to the radio). Resolves `done` with true when it has played out, false if stopped. */
export async function playNative(samples: Float32Array, rate: number, level: number): Promise<NativePlayback> {
  const p = plugin();
  if (!p) throw new Error('no-native');
  let finish: (ok: boolean) => void = () => undefined;
  const done = new Promise<boolean>((res) => { finish = res; });
  const sub = await p.addListener('playDone', (e: { completed?: boolean }) => { sub.remove(); finish(!!e?.completed); });
  try {
    const r = await p.play({ data: int16ToB64(toPcm(samples, level)), rate });
    const note = `Transmit audio: Android audio to ${r.device || 'the USB sound card'}${r.routed ? `, playing on ${r.routed}` : ''}, ${rate} Hz, level ${Math.round(level * 100)}%, media volume ${r.volume ?? '?'}`;
    audioNote(note);
    if (note !== lastOut) { lastOut = note; nlog?.('info', note); }
  } catch (e) { sub.remove(); audioNote(`Transmit audio failed: ${(e as Error).message}`); nlog?.('err', `Transmit audio to the USB sound card failed: ${(e as Error).message}`); throw e; }
  return { done, stop() { void p.stopPlay().catch(() => undefined); } };
}

/** Read (or set: unmute and raise) the USB sound chip's own playback volume. Android's audio for the card stops for a
 *  moment while this runs and comes back by itself (reopen the radio audio afterwards). */
export async function usbSoundCardVolume(set: boolean, level = 1): Promise<{ device: string; lines: string[] }> {
  const p = plugin();
  if (!p?.usbMixer) throw new Error('This needs the Android app');
  const r = await p.usbMixer({ set, level });
  audioNote(`${set ? 'Set' : 'Checked'} ${r.device}: ${r.lines.join(' | ')}`);
  return r;
}

/** The USB sound cards Android sees (address like "card=2;device=0", and a name). */
export async function usbSoundCards(): Promise<{ address: string; name: string }[]> {
  const p = plugin();
  if (!p?.list) return [];
  try { return (await p.list()).cards; } catch { return []; }
}
/** Which USB sound card to use when several are plugged in (empty: the first one). */
export async function chooseUsbSoundCard(c: { address: string; name: string } | null) {
  const p = plugin();
  if (p?.choose) await p.choose({ address: c?.address ?? '', name: c?.name ?? '' }).catch(() => undefined);
}
