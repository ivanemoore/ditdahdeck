/** Radio audio sample rate. 0 = let the phone/computer choose. */
let wanted = 0;
let audioLog: ((dir: 'info' | 'err', text: string) => void) | null = null;
export function setAudioLog(f: typeof audioLog) { audioLog = f; }
export function setAudioRate(hz: number) { wanted = hz > 0 ? hz : 0; }
export function audioRate() { return wanted; }

/** Open the radio's audio input at the chosen sample rate (falls back to the device default if that rate isn't possible). */
export async function openRadioInput(deviceId?: string): Promise<{ stream: MediaStream; ctx: AudioContext }> {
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
    tr.addEventListener('ended', () => audioLog?.('err', `Audio input ended by the system: ${tr.label || 'input'}`));
  }
  const ctx = makeContext();
  try {
    ctx.createMediaStreamSource(stream).disconnect();
    return { stream, ctx };
  } catch {
    // This browser can't resample a stream into a context with another rate: use the device's own rate.
    void ctx.close();
    return { stream, ctx: new AudioContext({ latencyHint: 'interactive' }) };
  }
}

/** An AudioContext at the chosen rate (used for audio to the radio too). */
export function makeContext(): AudioContext {
  if (wanted) { try { return new AudioContext({ latencyHint: 'interactive', sampleRate: wanted }); } catch { /* rate not allowed */ } }
  return new AudioContext({ latencyHint: 'interactive' });
}
