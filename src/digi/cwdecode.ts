// CW (Morse) decoder for receive audio: finds the tone, follows the keying envelope, adapts to the speed.
import { MORSE } from '../sounds';

const REVERSE = new Map<string, string>(Object.entries(MORSE).map(([ch, code]) => [code, ch]));
// Common prosigns sent as one character.
for (const [code, txt] of [['-...-', '='], ['.-.-.', '<AR>'], ['...-.-', '<SK>'], ['-.--.', '<KN>'], ['...-.', '<SN>'], ['........', '<HH>'], ['-.-.-', '<KA>']] as const) {
  if (!REVERSE.has(code)) REVERSE.set(code, txt);
}
export const decodeMorse = (code: string) => REVERSE.get(code) ?? (code ? '*' : '');

export interface CwDecoderOpts {
  sampleRate: number;
  /** Starting tone (Hz), usually the radio's CW pitch. */
  toneHz?: number;
  /** Follow the strongest tone within ± this many Hz of toneHz (0 = stay on toneHz). */
  afcHz?: number;
  /** Starting speed guess. */
  wpm?: number;
  /** Squelch in dB (see CwDecoder.squelchDb). */
  squelchDb?: number;
}

export class CwDecoder {
  onText: ((t: string) => void) | null = null;
  /** Estimated speed (WPM), tone (Hz) and signal-to-noise (dB) for the display. */
  wpm: number;
  tone: number;
  snrDb = 0;
  /** Signal must stand this many dB above the noise before anything is decoded (higher = less garbage, misses weak signals). */
  squelchDb = 14;
  centerHz: number;
  afcHz: number;

  private rate: number;
  private block: number;        // samples per envelope step (~5 ms)
  private stepMs: number;
  private i1 = 0; private i2 = 0; private q1 = 0; private q2 = 0;
  private bufN = 0;
  // Tone search: recent samples for the AFC.
  private hist: Float32Array;
  private histN = 0;
  private histPos = 0;
  private histLin: Float32Array | null = null;
  private dec = 1;
  private histRate = 0;
  private decAcc = 0;
  private decN = 0;
  // Local oscillator as a rotating phasor (no sin/cos per sample).
  private oc = 1; private os = 0; private oTone = 0; private rc = 1; private rs = 0;
  private sinceAfc = 0;
  // Envelope.
  private peak = 0;
  private noise = 0;
  private keyDown = false;
  private runMs = 0;            // length of the current mark or space
  private code = '';
  private ditMs: number;
  private dotMs: number;
  private dahMs: number;
  private wordDone = true;
  private lastMark = 0;
  private marks: number[] = [];
  private warmMs = 0;
  private afcCand = 0;
  private peakSlow = 0;
  // Several stations in a QSO, each at its own speed: remembered by tone, restored when that station comes back.
  private stations: { tone: number; dotMs: number; dahMs: number; at: number }[] = [];
  private overGap = false;
  private overMarks = 0;

  constructor(o: CwDecoderOpts) {
    this.rate = o.sampleRate;
    this.centerHz = this.tone = o.toneHz ?? 600;
    this.afcHz = o.afcHz ?? 250;
    this.wpm = o.wpm ?? 20;
    if (o.squelchDb !== undefined) this.squelchDb = o.squelchDb;
    this.ditMs = 1200 / this.wpm;
    this.dotMs = this.ditMs; this.dahMs = this.ditMs * 3;
    this.block = Math.max(32, Math.round(this.rate * 0.005));
    this.stepMs = (this.block / this.rate) * 1000;
    // The tone search works on a decimated copy (CW tones are below 1.5 kHz), so it stays cheap on phones.
    this.dec = Math.max(1, Math.floor(this.rate / 6000));
    this.histRate = this.rate / this.dec;
    this.hist = new Float32Array(Math.round(this.histRate * 0.25)); // 4 Hz resolution
  }

  setTone(hz: number) { this.centerHz = this.tone = hz; }
  reset() { this.marks = []; this.stations = []; this.overGap = false; this.overMarks = 0; this.code = ''; this.peak = 0; this.noise = 0; this.keyDown = false; this.runMs = 0; this.wordDone = true; }

  process(samples: Float32Array) {
    if (this.oTone !== this.tone) { const w = (2 * Math.PI * this.tone) / this.rate; this.rc = Math.cos(w); this.rs = Math.sin(w); this.oTone = this.tone; }
    const rc = this.rc, rs = this.rs, dec = this.dec;
    // Envelope filter: narrow enough to reject noise, wide enough for the keying at the current speed.
    const fc = Math.min(80, Math.max(18, 1600 / this.ditMs));
    const k = 1 - Math.exp((-2 * Math.PI * fc) / this.rate);
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      // Decimated history for the tone search (box average, then keep every dec-th value).
      this.decAcc += s;
      if (++this.decN === dec) {
        this.hist[this.histPos] = this.decAcc / dec;
        this.histPos = (this.histPos + 1) % this.hist.length;
        if (this.histN < this.hist.length) this.histN++;
        this.decAcc = 0; this.decN = 0;
      }
      // Mix the tone down to 0 Hz and low-pass it (two poles on each of I and Q).
      const nc = this.oc * rc - this.os * rs, ns = this.os * rc + this.oc * rs;
      this.oc = nc; this.os = ns;
      const c = nc, sn = ns;
      this.i1 += k * (s * c - this.i1); this.i2 += k * (this.i1 - this.i2);
      this.q1 += k * (s * sn - this.q1); this.q2 += k * (this.q1 - this.q2);
      if (++this.bufN === this.block) {
        // Keep the phasor on the unit circle (rounding drift).
        const m = 1 / Math.sqrt(this.oc * this.oc + this.os * this.os); this.oc *= m; this.os *= m;
        this.step(Math.hypot(this.i2, this.q2)); this.bufN = 0;
      }
    }
  }

  private goertzel(x: Float32Array, n: number, hz: number): number {
    const w = (2 * Math.PI * hz) / this.histRate, c = 2 * Math.cos(w);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const s0 = x[i] + c * s1 - s2; s2 = s1; s1 = s0; }
    return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / n;
  }

  private afc() {
    if (this.afcHz <= 0 || this.histN < this.hist.length) return;
    const n = this.hist.length;
    const x = (this.histLin ??= new Float32Array(n));
    x.set(this.hist.subarray(this.histPos), 0); x.set(this.hist.subarray(0, this.histPos), n - this.histPos);
    let best = this.tone, bestMag = 0, sum = 0, cnt = 0;
    for (let f = this.centerHz - this.afcHz; f <= this.centerHz + this.afcHz; f += 8) {
      if (f < 150) continue;
      const m = this.goertzel(x, n, f);
      sum += m; cnt++;
      if (m > bestMag) { bestMag = m; best = f; }
    }
    // Move only to a tone that clearly stands out, and only gradually unless it's far away.
    if (!cnt || bestMag < (sum / cnt) * 4) { this.afcCand = 0; return; }
    if (Math.abs(best - this.tone) <= 40) { this.tone = this.tone * 0.7 + best * 0.3; this.afcCand = 0; return; }
    // A jump to another tone needs to be seen twice in a row (a noise peak won't be).
    if (this.afcCand && Math.abs(best - this.afcCand) <= 20) { this.tone = best; this.afcCand = 0; this.marks = []; }
    else this.afcCand = best;
  }

  private step(mag: number) {
    if (this.warmMs < 300) { this.warmMs += this.stepMs; this.noise = this.noise ? this.noise * 0.8 + mag * 0.2 : mag; this.peak = Math.max(this.peak, mag); return; }
    if ((this.sinceAfc += this.stepMs) >= 250) { this.sinceAfc = 0; if (!this.keyDown || this.runMs > 200) this.afc(); }
    // Peak: quick up, slow down; during a mark it falls quickly to the mark's level, so the threshold follows a
    // fading (QSB) signal down. The squelch uses a slower peak so a fade doesn't shut it. Noise: the key-up level.
    { const pd = this.keyDown ? 0.98 : 0.997; this.peak = mag > this.peak ? this.peak * 0.6 + mag * 0.4 : this.peak * pd + mag * (1 - pd); }
    this.peakSlow = mag > this.peakSlow ? this.peakSlow * 0.6 + mag * 0.4 : this.peakSlow * 0.997 + mag * 0.003;

    if (this.noise === 0) this.noise = mag;
    else if (!this.keyDown && mag < (this.noise + this.peak) / 2) this.noise = this.noise * 0.97 + mag * 0.03;
    else if (mag < this.noise) this.noise = this.noise * 0.9 + mag * 0.1;
    this.snrDb = this.noise > 0 ? 20 * Math.log10(Math.max(1e-9, this.peakSlow) / this.noise) : 0;
    const squelched = this.snrDb < this.squelchDb;
    const hi = this.noise + (this.peak - this.noise) * 0.5, lo = this.noise + (this.peak - this.noise) * 0.35;
    const down = squelched ? false : this.keyDown ? mag > lo : mag > hi;

    if (down === this.keyDown) {
      this.runMs += this.stepMs;
      if (!down) this.checkGap();
      return;
    }
    const len = this.runMs;
    // A very short space inside a mark (noise dip): treat as part of the mark.
    if (!this.keyDown && down && len < Math.min(this.dotMs * 0.3, 20) && this.lastMark > 0) { this.runMs = this.lastMark + len + this.stepMs; this.code = this.code.slice(0, -1); this.keyDown = true; return; }
    this.runMs = this.stepMs;
    if (this.keyDown) this.endMark(len);
    this.keyDown = down;
  }

  private endMark(ms: number) {
    this.lastMark = 0;
    if (ms < Math.max(12, this.dotMs * 0.4)) return; // a click or noise burst
    this.lastMark = ms;
    // First mark of a new over: if a station we've heard before is on this tone, start from its speed.
    if (this.overGap) {
      this.overGap = false; this.overMarks = 0; this.marks = [];
      const st = this.stations.find((x) => Math.abs(x.tone - this.tone) <= 12);
      if (st) { this.dotMs = st.dotMs; this.dahMs = st.dahMs; }
    }
    this.overMarks++;
    // Two clusters (dots and dahs). Look at the recent marks: the biggest jump in length (sorted) is the split.
    this.marks.push(ms); if (this.marks.length > 24) this.marks.shift();
    // Early in an over (a new station, perhaps at another speed) a mark far outside the dot/dah model
    // re-centres it straight away instead of being misread for the next dozen characters.
    if (this.overMarks <= 12) {
      // A station heard before whose speed fits these first marks better: switch to it.
      if (this.overMarks <= 5 && this.stations.length) {
        const cost = (dot: number, dah: number) => this.marks.reduce((a, m) => a + Math.min(Math.abs(Math.log(m / dot)), Math.abs(Math.log(m / dah))), 0);
        let best = cost(this.dotMs, this.dahMs), pick: { dotMs: number; dahMs: number } | null = null;
        for (const st of this.stations) { const c = cost(st.dotMs, st.dahMs); if (c < best * 0.7) { best = c; pick = st; } }
        if (pick) { this.dotMs = pick.dotMs; this.dahMs = pick.dahMs; }
      }
      if (ms > this.dahMs * 1.9) { this.dahMs = ms; this.dotMs = ms / 3; }
      else if (ms < this.dotMs * 0.55) { this.dotMs = ms; this.dahMs = ms * 3; }
    }
    const sorted = [...this.marks].sort((x, y) => x - y);
    let gapAt = -1, gapRatio = 1.7;
    for (let i = 1; i < sorted.length; i++) { const r = sorted[i] / sorted[i - 1]; if (r > gapRatio) { gapRatio = r; gapAt = i; } }
    if (gapAt > 0 && this.marks.length >= 4) {
      const lowSet = sorted.slice(0, gapAt), highSet = sorted.slice(gapAt);
      const med = (a: number[]) => a[Math.floor(a.length / 2)];
      const d = med(lowSet), h = med(highSet);
      const k = this.overMarks <= 12 ? 0.8 : 0.5;
      if (h / d < 4.5) { this.dotMs = this.dotMs * (1 - k) + d * k; this.dahMs = this.dahMs * (1 - k) + h * k; }
    }
    const split = Math.sqrt(this.dotMs * this.dahMs);
    const isDah = ms > split;
    // Only one kind seen lately: follow it, keeping dahs three dots long.
    if (gapAt <= 0 && this.marks.length >= 6) {
      const m = sorted[Math.floor(sorted.length / 2)];
      if (m > split) { this.dahMs = this.dahMs * 0.7 + m * 0.3; this.dotMs = this.dahMs / 3; } else { this.dotMs = this.dotMs * 0.7 + m * 0.3; this.dahMs = this.dotMs * 3; }
    }
    this.dotMs = Math.min(400, Math.max(15, this.dotMs)); this.dahMs = Math.min(1200, Math.max(45, this.dahMs));
    this.ditMs = (this.dotMs + this.dahMs / 3) / 2;
    this.wpm = Math.round(1200 / this.ditMs);
    this.code += isDah ? '-' : '.';
    if (this.code.length > 8) this.code = this.code.slice(-8);
    this.wordDone = false;
  }

  private checkGap() {
    const gap = this.runMs;
    if (this.code && gap > this.ditMs * 2) { this.onText?.(decodeMorse(this.code)); this.code = ''; }
    if (!this.code && !this.wordDone && gap > this.ditMs * 5) { this.onText?.(' '); this.wordDone = true; }
    // A long pause ends an over: remember this station's speed by its tone.
    if (!this.overGap && this.overMarks >= 8 && gap > Math.max(650, this.ditMs * 10)) {
      this.overGap = true;
      const now = Date.now();
      const st = this.stations.find((x) => Math.abs(x.tone - this.tone) <= 12);
      if (st) Object.assign(st, { tone: this.tone, dotMs: this.dotMs, dahMs: this.dahMs, at: now });
      else { this.stations.push({ tone: this.tone, dotMs: this.dotMs, dahMs: this.dahMs, at: now }); if (this.stations.length > 4) this.stations.sort((a, b) => b.at - a.at).pop(); }
    }
  }
}

/** Keyed CW audio for tests: text at a speed and tone, with optional noise. */
export function cwAudio(text: string, wpm: number, toneHz: number, rate: number, noise = 0, amp = 0.5): Float32Array {
  const dit = (1.2 / wpm) * rate;
  const marks: [number, number][] = [];
  let t = Math.round(rate * 0.3);
  for (const word of text.toUpperCase().split(' ')) {
    for (const ch of word) {
      const code = MORSE[ch];
      if (!code) continue;
      for (const el of code) { const d = (el === '.' ? 1 : 3) * dit; marks.push([t, d]); t += d + dit; }
      t += 2 * dit;
    }
    t += 4 * dit;
  }
  const out = new Float32Array(Math.round(t + rate * 0.5));
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  for (let i = 0; i < out.length; i++) out[i] = noise * rnd() * 2;
  const ramp = Math.round(rate * 0.004);
  for (const [s, d] of marks) {
    for (let i = 0; i < d; i++) {
      const env = Math.min(1, i / ramp, (d - i) / ramp);
      out[Math.round(s) + i] += amp * env * Math.sin((2 * Math.PI * toneHz * i) / rate);
    }
  }
  return out;
}
