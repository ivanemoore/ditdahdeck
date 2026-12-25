// Olivia MFSK (Pawel Jalocha's design, as in fldigi): T tones over B Hz, 7-bit characters, each block of
// log2(T) characters spread over 64 symbols with Walsh–Hadamard codes, a scrambling code and bit rotation.
// Processing runs at 8000 samples/s like fldigi; audio is resampled on the way in and out.
// Contestia (also Jalocha's, in fldigi) is the same scheme with 6-bit characters (upper case only), 32-symbol blocks,
// another scrambling code and shift: about twice as fast for the same tones and bandwidth.
export interface OliviaMode { tones: number; bw: number; contestia?: boolean }
export const OLIVIA_MODES: OliviaMode[] = [
  { tones: 4, bw: 125 }, { tones: 4, bw: 250 }, { tones: 8, bw: 250 }, { tones: 8, bw: 500 },
  { tones: 16, bw: 500 }, { tones: 16, bw: 1000 }, { tones: 32, bw: 1000 },
];
export const CONTESTIA_MODES: OliviaMode[] = [
  { tones: 4, bw: 125 }, { tones: 4, bw: 250 }, { tones: 8, bw: 250 }, { tones: 4, bw: 500 }, { tones: 8, bw: 500 },
  { tones: 16, bw: 500 }, { tones: 8, bw: 1000 }, { tones: 16, bw: 1000 }, { tones: 32, bw: 1000 },
].map((m) => ({ ...m, contestia: true }));
export const oliviaName = (m: OliviaMode) => `${m.tones}/${m.bw}`;
const SR = 8000;
/** The block code's constants: 7-bit characters over 64 symbols (Olivia) or 6-bit over 32 (Contestia). */
function codeOf(m: OliviaMode) {
  return m.contestia ? { per: 32, scramble: 0xedb88320n, shift: 5, mask: 63 } : { per: 64, scramble: 0xe257e6d0291574ecn, shift: 13, mask: 127 };
}
/** Contestia's 6-bit character set (fldigi pj_mfsk.h). */
export function contestiaCode(c: string): number {
  let ch = c.toUpperCase().charCodeAt(0);
  if (ch === 32) return 59;
  if (ch === 13) return 60;
  if (ch === 10 || ch === 0) return 0;
  if (ch >= 33 && ch <= 90) return ch - 32;
  if (ch === 8) return 61;
  ch = 63; return ch - 32;
}
function contestiaChar(v: number): number {
  if (v === 0) return 0;
  if (v === 59) return 32;
  if (v === 60) return 10; // \r: shown as a new line
  if (v === 61) return 8;
  return v + 32;
}

const log2 = (n: number) => Math.round(Math.log2(n));
/** Samples per FFT (= 2 symbols) and the first tone's FFT bin, the same way fldigi works them out. */
export function oliviaLayout(m: OliviaMode, centerHz: number) {
  const bits = log2(m.tones);
  const symLen = 2 ** (bits + 7 - log2(m.bw / 125));
  const fcOffset = m.contestia ? m.bw / 2 : (m.bw * (1 - 0.5 / m.tones)) / 2;
  const firstCarrier = Math.floor((symLen / 16) * ((centerHz - fcOffset) / 500)) + 1;
  return { bits, symLen, step: symLen / 2, firstCarrier, binHz: SR / symLen, toneHz: (2 * SR) / symLen };
}

function ifht(d: number[]) {
  for (let step = d.length / 2; step >= 1; step /= 2)
    for (let p = 0; p < d.length; p += 2 * step)
      for (let q = p; q < p + step; q++) { const a = d[q], b = d[q + step]; d[q] = a - b; d[q + step] = a + b; }
}
function fht(d: Float64Array) {
  for (let step = 1; step < d.length; step *= 2)
    for (let p = 0; p < d.length; p += 2 * step)
      for (let q = p; q < p + step; q++) { const a = d[q], b = d[q + step]; d[q] = b + a; d[q + step] = b - a; }
}
const gray = (v: number) => v ^ (v >> 1);
const binary = (g: number) => { let b = g; for (let s = 1; s < 16; s <<= 1) b ^= b >> s; return b; };

/** One block of log2(T) characters → 64 (Olivia) or 32 (Contestia) tone numbers (before Gray coding). */
export function encodeBlock(chars: number[], bits: number, contestia = false): number[] {
  const { per: PER_BLOCK, scramble, shift: SHIFT, mask } = codeOf({ tones: 2, bw: 125, contestia });
  const scrambleBit = (k: number) => Number((scramble >> BigInt(k & (PER_BLOCK - 1))) & 1n);
  const out = new Array<number>(PER_BLOCK).fill(0);
  for (let fb = 0; fb < bits; fb++) {
    const ch = (chars[fb] ?? 0) & mask;
    const w = new Array<number>(PER_BLOCK).fill(0);
    if (ch < PER_BLOCK) w[ch] = 1; else w[ch - PER_BLOCK] = -1;
    ifht(w);
    let code = (fb * SHIFT) & (PER_BLOCK - 1);
    let rot = 0;
    for (let t = 0; t < PER_BLOCK; t++) {
      if (scrambleBit(code)) w[t] = -w[t];
      code = (code + 1) & (PER_BLOCK - 1);
      if (w[t] < 0) { let b = fb + rot; if (b >= bits) b -= bits; out[t] |= 1 << b; }
      rot++; if (rot >= bits) rot -= bits;
    }
  }
  return out;
}

/** Olivia audio at `sampleRate`, centred on `centerHz`. */
export function encodeOlivia(text: string, m: OliviaMode, centerHz: number, sampleRate: number, amp = 0.8): Float32Array {
  const L = oliviaLayout(m, centerHz);
  const chars = [0, ...[...text].map((c) => (m.contestia ? contestiaCode(c) : c.charCodeAt(0) & 127))];
  while (chars.length % L.bits) chars.push(0);
  chars.push(...new Array(L.bits).fill(0)); // a block of nulls to flush the receiver
  const symbols: number[] = [];
  for (let i = 0; i < chars.length; i += L.bits) symbols.push(...encodeBlock(chars.slice(i, i + L.bits), L.bits, !!m.contestia));
  // Each symbol is a tone shaped by (1 − cos) over two symbol periods, overlapping its neighbours.
  const n8 = (symbols.length + 1) * L.step + L.symLen;
  const x = new Float32Array(n8);
  let phase = 0;
  for (let s = 0; s < symbols.length; s++) {
    const f = ((L.firstCarrier + 2 * gray(symbols[s])) * SR) / L.symLen;
    const w = (2 * Math.PI * f) / SR;
    const t0 = s * L.step;
    for (let t = 0; t < L.symLen; t++) x[t0 + t] += Math.cos(phase + w * t) * 0.5 * (1 - Math.cos((2 * Math.PI * t) / L.symLen));
    phase += w * L.step + (s % 2 ? Math.PI / 2 : -Math.PI / 2);
  }
  // resample 8 kHz → output rate (linear interpolation is fine for tones well below 4 kHz)
  const ratio = sampleRate / SR;
  const out = new Float32Array(Math.floor(n8 * ratio));
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = amp / (peak || 1);
  for (let i = 0; i < out.length; i++) {
    const p = i / ratio, k = Math.floor(p), f = p - k;
    out[i] = g * ((x[k] ?? 0) * (1 - f) + (x[k + 1] ?? 0) * f);
  }
  return out;
}

// ---- receive ----
function fftMag(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/**
 * Streaming Olivia receiver. It tries several timing phases and frequency offsets at once, decodes every
 * 64-symbol window, and prints from the one whose blocks decode most cleanly (that also finds block sync).
 */
export class OliviaDecoder {
  onChar: ((ch: string) => void) | null = null;
  quality = 0;      // 0..1
  squelch = 0.35;
  center: number;
  private L: ReturnType<typeof oliviaLayout>;
  private rp = 0;            // resampler position (input samples)
  private hist = new Float32Array(0);
  private hn = 0;
  private win: Float64Array;
  private PH = 4;            // timing phases per symbol
  private OFF = 8;           // ± FFT bins of tuning error searched
  private soft: Float32Array[][]; // [phase][offset] ring of soft bits, 64 symbols × bits
  private sp = 0;            // symbols received per phase
  private score: Float32Array; // per candidate & block alignment
  private bestIdx = -1;
  private lastPrint = -1000;
  private bestVal = 0;
  private per: number;
  private scrambleBit: (k: number) => number;
  private shift: number;
  constructor(centerHz: number, private rate: number, private mode: OliviaMode) {
    this.center = centerHz;
    const c = codeOf(mode);
    this.per = c.per; this.shift = c.shift;
    this.scrambleBit = (k: number) => Number((c.scramble >> BigInt(k & (c.per - 1))) & 1n);
    const PER_BLOCK = this.per;
    this.L = oliviaLayout(mode, centerHz);
    this.win = new Float64Array(this.L.symLen).map((_, t) => 0.5 * (1 - Math.cos((2 * Math.PI * t) / this.L.symLen)));
    this.hist = new Float32Array(this.L.symLen);
    const nOff = 2 * this.OFF + 1;
    this.soft = Array.from({ length: this.PH }, () => Array.from({ length: nOff }, () => new Float32Array(PER_BLOCK * this.L.bits)));
    this.score = new Float32Array(this.PH * nOff * PER_BLOCK);
  }
  get freq() { return this.center; }
  setFreq(hz: number) { this.center = hz; this.L = oliviaLayout(this.mode, hz); this.score.fill(0); this.bestIdx = -1; this.bestVal = 0; }

  process(x: Float32Array) {
    // resample to 8 kHz with a little low-pass (averaging) first
    const ratio = this.rate / SR;
    for (; this.rp < x.length; this.rp += ratio) {
      const k = Math.floor(this.rp), f = this.rp - k;
      const a = x[k], b = k + 1 < x.length ? x[k + 1] : a;
      this.push(a * (1 - f) + b * f);
    }
    this.rp -= x.length;
  }

  private push(v: number) {
    const N = this.L.symLen;
    this.hist[this.hn % N] = v;
    this.hn++;
    const hop = this.L.step / this.PH;
    if (this.hn >= N && this.hn % hop === 0) this.analyse((this.hn / hop) % this.PH);
  }

  private analyse(phase: number) {
    const N = this.L.symLen, re = new Float64Array(N), im = new Float64Array(N);
    for (let t = 0; t < N; t++) re[t] = this.hist[(this.hn + t) % N] * this.win[t];
    fftMag(re, im);
    const bits = this.L.bits, T = this.mode.tones;
    const p = new Float64Array(N / 2);
    for (let k = 0; k < N / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    const nOff = 2 * this.OFF + 1;
    if (phase === 0) {
      this.sp++;
      // re-find the best candidate exactly once per symbol (scores also decay)
      let b = 0, bi = -1;
      for (let i = 0; i < this.score.length; i++) if (this.score[i] > b) { b = this.score[i]; bi = i; }
      this.bestVal = b; this.bestIdx = bi;
    }
    const slot = this.sp % this.per;
    for (let o = 0; o < nOff; o++) {
      const first = this.L.firstCarrier + o - this.OFF;
      // tone energies → symbol probabilities → soft bits (fldigi's soft decision)
      const e = new Float64Array(T);
      let tot = 0, peak = 0;
      for (let i = 0; i < T; i++) { const k = first + 2 * i; e[i] = k > 0 && k < p.length ? p[k] : 0; tot += e[i]; if (e[i] > peak) peak = e[i]; }
      const noise = (tot - peak) / (T - 1) / 2 || 1e-12;
      const prob = new Float64Array(T);
      let ps = 0;
      for (let i = 0; i < T; i++) { prob[i] = Math.exp(-Math.min(700, (tot - e[i]) / (2 * noise))); ps += prob[i]; }
      const ring = this.soft[phase][o];
      for (let b = 0; b < bits; b++) {
        let p0 = 1e-30, p1 = 1e-30;
        for (let i = 0; i < T; i++) { if (binary(i) & (1 << b)) p1 += prob[i] / ps; else p0 += prob[i] / ps; }
        ring[slot * bits + b] = Math.max(-20, Math.min(20, Math.log(p0 / p1)));
      }
      this.tryBlock(phase, o, slot);
    }
  }

  /** Decode the 64 symbols ending now for candidate (phase, offset); track how good each alignment is. */
  private tryBlock(phase: number, o: number, slot: number) {
    const bits = this.L.bits, ring = this.soft[phase][o];
    const PER_BLOCK = this.per, SHIFT = this.shift, scrambleBit = this.scrambleBit;
    const start = (slot + 1) % PER_BLOCK; // oldest symbol in the window
    const chars: number[] = [];
    let sig = 0, noise = 0;
    const w = new Float64Array(PER_BLOCK);
    for (let fb = 0; fb < bits; fb++) {
      let code = (fb * SHIFT) & (PER_BLOCK - 1), rot = fb;
      for (let t = 0; t < PER_BLOCK; t++) {
        let v = ring[((start + t) % PER_BLOCK) * bits + rot];
        if (scrambleBit(code)) v = -v;
        w[t] = v;
        code = (code + 1) & (PER_BLOCK - 1);
        rot++; if (rot >= bits) rot -= bits;
      }
      fht(w);
      let pk = 0, pos = 0, sq = 0;
      for (let t = 0; t < PER_BLOCK; t++) { sq += w[t] * w[t]; if (Math.abs(w[t]) > Math.abs(pk)) { pk = w[t]; pos = t; } }
      chars.push(pk < 0 ? pos + PER_BLOCK : pos);
      sig += Math.abs(pk); noise += (sq - pk * pk) / (PER_BLOCK - 1);
    }
    const snr = sig / bits / Math.sqrt(noise / bits || 1e-12); // ~1 for noise, up to ~8 when clean
    const nOff = 2 * this.OFF + 1;
    const idx = (phase * nOff + o) * PER_BLOCK + slot;
    this.score[idx] = this.score[idx] * 0.7 + snr * 0.3;
    // Print only from the best candidate and its block alignment.
    if (idx === this.bestIdx) this.bestVal = this.score[idx];
    else if (this.score[idx] > this.bestVal) { this.bestVal = this.score[idx]; this.bestIdx = idx; }
    if (this.bestIdx === idx) {
      this.quality = Math.max(0, Math.min(1, (this.score[idx] - 2) / 4));
      // One block per 64 symbols, from a candidate that has decoded well for a while.
      if (this.quality >= this.squelch && snr > 3.2 && this.sp - this.lastPrint >= PER_BLOCK - 2) {
        this.lastPrint = this.sp;
        for (const raw of chars) { const c = this.mode.contestia ? contestiaChar(raw) : raw; if (c >= 32 || c === 10) this.onChar?.(String.fromCharCode(c)); }
      }
    }
  }
}
