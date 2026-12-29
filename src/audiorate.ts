/** Radio audio sample rate. 0 = let the phone/computer choose. */
let wanted = 0;
let audioLog: ((dir: 'info' | 'err', text: string) => void) | null = null;
export function setAudioLog(f: typeof audioLog) { audioLog = f; }
export function setAudioRate(hz: number) { wanted = hz > 0 ? hz : 0; }
export function audioRate() { return wanted; }

/** Open the radio's audio input at the chosen sample rate (falls back to the device default if that rate isn't possible). */
/** A computer's or phone's own microphone (not a radio's USB sound card). */
/**
 * DitDahDeck is quitting or reloading: the system ends every input then, and that's not "the sound card went away"
 * (Dec 2026: quitting left "Audio input ended by the system" and "Radio audio went away" in the error list, shown
 * on the next start). Inputs ending are reported half a second later, and not at all once this is set.
 */
export let appClosing = false;
if (typeof window !== 'undefined') for (const ev of ['beforeunload', 'pagehide']) window.addEventListener?.(ev, () => { appClosing = true; });
/** The desktop app is about to quit (it asks the page to stop transmitting first): from now on, nothing is an error. */
export function markAppClosing() { appClosing = true; }
/** Run `f` a moment after an input ended, unless DitDahDeck is closing (or closes meanwhile). */
export function afterInputEnded(f: () => void) { if (appClosing) return; setTimeout(() => { if (!appClosing) f(); }, 500); }
export const isComputerMic = (label: string) => /microphone|built-?in|internal|webcam|camera|airpods|headset|iphone/i.test(label) && !/usb|codec|digirig|signalink|ic-|ft-|ts-|k[34]|kx|qmx|g90|xiegu|cm1\d\d/i.test(label);
const micWarned = new Set<string>(); // say it once per session (some people really do listen through the mic)
/** `quiet`: the default input, opened to find the radio's (audiohub.ts says what it ends up doing with a microphone). */
export async function openRadioInput(deviceId?: string, quiet = false): Promise<{ stream: MediaStream; ctx: AudioContext }> {
  const audio: MediaTrackConstraints = {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1,
  };
  if (wanted) audio.sampleRate = { ideal: wanted };
  const stream = await navigator.mediaDevices.getUserMedia({ audio });
  const tr = stream.getAudioTracks()[0];
  if (tr) {
    const st = tr.getSettings();
    audioLog?.('info', `Audio opened: ${tr.label || 'input'} ${st.sampleRate ?? '?'} Hz`);
    if (!quiet && isComputerMic(tr.label) && !micWarned.has(tr.label) && micWarned.add(tr.label)) audioLog?.('err', `Listening on ${tr.label}, not the radio's sound card: the waterfall, CW decoder and FT8 will hear the room. Pick the radio's USB audio in Settings → Radio → Audio.`);
    if (!quiet || !isComputerMic(tr.label)) tr.addEventListener('ended', () => afterInputEnded(() => audioLog?.('err', `Audio input ended by the system: ${tr.label || 'input'}`)));
  }
  const ctx = captureContext(true);
  try {
    ctx.createMediaStreamSource(stream).disconnect();
    return { stream, ctx };
  } catch {
    // This browser can't resample a stream into a context with another rate: use the device's own rate.
    void ctx.close();
    return { stream, ctx: captureContext(false) };
  }
}

const isAndroid = () => typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform() === 'android';
let captureNoted = '';
/**
 * The context that only listens. A Web Audio context always plays to a sound output too, and on Android that output
 * is the USB sound card, i.e. the radio: a nonstop low-latency stream to the radio on top of the one from it, which
 * made the FT-710 drop off the phone's USB every ~20 s. So on Android it plays to no device at all where the system
 * allows that, and otherwise uses relaxed (larger) buffers.
 */
function captureContext(withRate: boolean): AudioContext {
  const rate = withRate && wanted ? { sampleRate: wanted } : {};
  if (!isAndroid()) {
    // Computers too: listen without a sound output where the browser allows it. Otherwise the context streams to the
    // default output nonstop, and that can be the radio's own USB sound card (a Mac often makes it the default; in a
    // Windows VM it may be the only output): the stream out to the radio then starved the stream in (silence after a
    // moment in a UTM Windows VM).
    try {
      const c = new AudioContext({ latencyHint: 'interactive', sinkId: { type: 'none' }, ...rate } as unknown as AudioContextOptions);
      const sink = (c as AudioContext & { sinkId?: unknown }).sinkId;
      if (sink && typeof sink === 'object' && (sink as { type?: string }).type === 'none') { note('Audio: listening without a sound output'); return c; }
      void c.close();
    } catch { /* no sinkId option here, or that rate */ }
    return withRate ? makeContext() : new AudioContext({ latencyHint: 'interactive' });
  }
  try {
    const opts = { latencyHint: 'playback', sinkId: { type: 'none' }, ...rate } as unknown as AudioContextOptions;
    const c = new AudioContext(opts);
    const sink = (c as AudioContext & { sinkId?: unknown }).sinkId;
    if (sink && typeof sink === 'object' && (sink as { type?: string }).type === 'none') { note('Audio: listening without a sound output'); return c; }
    note('Audio: listening (this phone always plays to a sound output; using larger buffers)');
    return c;
  } catch { /* no sinkId option here */ }
  try { const c = new AudioContext({ latencyHint: 'playback', ...rate }); note('Audio: listening with larger buffers'); return c; } catch { /* rate not allowed */ }
  return new AudioContext({ latencyHint: 'playback' });
}
function note(m: string) { if (captureNoted !== m) { captureNoted = m; audioLog?.('info', m); } }

/** An AudioContext at the chosen rate (used for audio to the radio too). */
export function makeContext(): AudioContext {
  if (wanted) { try { return new AudioContext({ latencyHint: 'interactive', sampleRate: wanted }); } catch { /* rate not allowed */ } }
  return new AudioContext({ latencyHint: 'interactive' });
}
