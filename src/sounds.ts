// Alert sounds, made with Web Audio (no audio files). Each alert type can use a different one.
export type SoundId = 'chime' | 'ding' | 'beep' | 'rising' | 'alarm' | 'morse' | 'none';
export const SOUNDS: { id: SoundId; label: string }[] = [
  { id: 'chime', label: 'Chime' },
  { id: 'ding', label: 'Bell' },
  { id: 'beep', label: 'Double beep' },
  { id: 'rising', label: 'Rising tones' },
  { id: 'alarm', label: 'Alarm' },
  { id: 'morse', label: 'Callsign in Morse' },
  { id: 'none', label: 'No sound' },
];

export const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '/': '-..-.',
};

/** Tone list for the Morse sound: [startSec, durSec] at `wpm`. */
export function morseTimings(text: string, wpm = 25): [number, number][] {
  const dit = 1.2 / wpm;
  const out: [number, number][] = [];
  let t = 0;
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') { t += 4 * dit; continue; }
    const code = MORSE[ch];
    if (!code) continue;
    for (const el of code) { const d = el === '.' ? dit : 3 * dit; out.push([t, d]); t += d + dit; }
    t += 2 * dit;
  }
  return out;
}

type Tone = { f: number; at: number; dur: number; type?: OscillatorType; gain?: number };
function plan(id: SoundId, call: string): Tone[] {
  switch (id) {
    case 'chime': return [{ f: 880, at: 0, dur: 0.16 }, { f: 1320, at: 0.18, dur: 0.16 }];
    case 'ding': return [{ f: 1568, at: 0, dur: 0.9 }, { f: 3136, at: 0, dur: 0.5, gain: 0.3 }];
    case 'beep': return [{ f: 1000, at: 0, dur: 0.09, type: 'square', gain: 0.4 }, { f: 1000, at: 0.16, dur: 0.09, type: 'square', gain: 0.4 }];
    case 'rising': return [660, 880, 1100].map((f, i) => ({ f, at: i * 0.12, dur: 0.1 }));
    case 'alarm': return [0, 1, 2, 3].map((i) => ({ f: i % 2 ? 750 : 1050, at: i * 0.16, dur: 0.14, type: 'sawtooth' as OscillatorType, gain: 0.35 }));
    case 'morse': return morseTimings(call || 'K', 25).slice(0, 60).map(([at, dur]) => ({ f: 700, at, dur }));
    default: return [];
  }
}

/** The output alert sounds go to (undefined = the system default). */
let sinkId: string | undefined;
export const setSoundOutput = (id: string | undefined) => { sinkId = id || undefined; };

export function playSound(id: SoundId, opts: { call?: string; volume?: number; vibrate?: boolean } = {}) {
  const tones = plan(id, opts.call ?? '');
  if (tones.length) {
    try {
      // sinkId: a chosen output (not the radio's USB sound card, which may be the Mac's default output).
      let ctx: AudioContext;
      try { ctx = sinkId ? new AudioContext({ sinkId } as AudioContextOptions) : new AudioContext(); } catch { ctx = new AudioContext(); } // that output went away
      const vol = Math.max(0.02, Math.min(1, opts.volume ?? 0.6)) * 0.4;
      const t0 = ctx.currentTime + 0.02;
      let end = 0;
      for (const t of tones) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = t.type ?? 'sine';
        o.frequency.value = t.f;
        const peak = vol * (t.gain ?? 1);
        const decay = id === 'ding';
        g.gain.setValueAtTime(0.0001, t0 + t.at);
        g.gain.exponentialRampToValueAtTime(peak, t0 + t.at + 0.005);
        if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.at + t.dur);
        else { g.gain.setValueAtTime(peak, t0 + t.at + Math.max(0.006, t.dur - 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.at + t.dur); }
        o.connect(g).connect(ctx.destination);
        o.start(t0 + t.at); o.stop(t0 + t.at + t.dur + 0.02);
        end = Math.max(end, t.at + t.dur);
      }
      setTimeout(() => void ctx.close(), (end + 0.5) * 1000);
    } catch { /* no audio */ }
  }
  if (opts.vibrate !== false && id !== 'none' && 'vibrate' in navigator) navigator.vibrate?.([80, 60, 80]);
}
