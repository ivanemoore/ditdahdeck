// THOR (Dave Freese W1HKJ and Murray Greenman ZL1BPU, in fldigi): 18 tones with incremental frequency keying (IFK+:
// each symbol is the step from the last tone, so tuning and drift don't matter), plus MFSK's convolutional code,
// interleaver and varicode. THOR8/11/16/22 here; THOR16 and THOR22 are the NBEMS ones.
//
// A TypeScript port of fldigi's src/thor/thor.cxx (GPL-3.0, Copyright (C) Dave Freese W1HKJ and the fldigi
// developers): several sliding DFTs offset by a fraction of a bin ("paths"), the loudest bin each symbol, the step
// from the last one decoded to a nibble, deinterleaved and Viterbi-decoded. Secondary (idle) text, pictures and the
// long-constraint THOR25x4–100 aren't supported; the front end is DitDahDeck's own (a mixer and low-pass instead of
// fldigi's Hilbert filter and IF).
import { ConvEncoder, Interleave, MFSK_VARICODE, variBits, Viterbi } from './mfsk';

export interface ThorMode { name: string; sr: number; symlen: number; ds: number }
export const THOR_MODES: Record<string, ThorMode> = {
  THOR8: { name: 'THOR8', sr: 8000, symlen: 1024, ds: 2 },
  THOR11: { name: 'THOR11', sr: 11025, symlen: 1024, ds: 1 },
  THOR16: { name: 'THOR16', sr: 8000, symlen: 512, ds: 1 },
  THOR22: { name: 'THOR22', sr: 11025, symlen: 512, ds: 1 },
};
const NT = 18, PATHS = 5, EXTONES = 9, BASEF = 1500;
const VARIDEC = new Map(MFSK_VARICODE.map((v, i) => [v, i]));
const toneSpacing = (m: ThorMode) => m.sr * m.ds / m.symlen;

// ---------------- transmit ----------------
/** The audio for `text`, centred on `centerHz`. */
export function encodeThor(text: string, mode: ThorMode, centerHz: number, sampleRate: number, amp = 0.8): Float32Array {
  const ts = toneSpacing(mode), bw = NT * ts, SR = mode.sr;
  const enc = new ConvEncoder(), inlv = new Interleave(4, 10, true);
  const tones: number[] = [];
  let prev = 0, sh = 0, st = 0;
  const sym = (s: number) => { prev = (prev + 2 + s) % NT; tones.push(prev); };
  const pushBits = (data: number, send: boolean) => {
    for (let i = 0; i < 2; i++) {
      sh = (sh << 1) | ((data >> i) & 1); st++;
      if (st === 4) { const v = inlv.bits(sh); if (send) sym(v); sh = 0; st = 0; }
    }
  };
  const char = (c: number) => { for (const b of variBits(c)) pushBits(enc.encode(Number(b)), true); };
  { const d = enc.encode(0); for (let k = 0; k < 1400; k++) pushBits(d, false); } // Clearbits
  for (let j = 0; j < 16; j++) sym(0);               // the preamble
  char(0);                                            // idle
  char(13); char(2); char(13);                        // CR STX CR
  for (const ch of text) char(ch.charCodeAt(0) & 255);
  char(13); char(4); char(13);                        // CR EOT CR
  for (let i = 0; i < 12; i++) char(0);               // flush (fldigi sends 4; more, so a receiver gets the last words through its interleaver and decoder)
  const n = tones.length * mode.symlen, x = new Float32Array(n);
  let ph = 0, k = 0;
  for (const t of tones) {
    const inc = 2 * Math.PI * ((t + 0.5) * ts + centerHz - bw / 2) / SR;
    for (let i = 0; i < mode.symlen; i++) { x[k++] = Math.cos(ph); ph -= inc; if (ph < 0) ph += 2 * Math.PI; }
  }
  const ratio = sampleRate / SR, out = new Float32Array(Math.floor(n * ratio));
  for (let i = 0; i < out.length; i++) { const p = i / ratio, j = Math.floor(p), f = p - j; out[i] = amp * ((x[j] ?? 0) * (1 - f) + (x[j + 1] ?? 0) * f); }
  const r = Math.min(out.length / 2, Math.round(0.02 * sampleRate));
  for (let i = 0; i < r; i++) { const g = i / r; out[i] *= g; out[out.length - 1 - i] *= g; }
  return out;
}

// ---------------- receive ----------------
export class ThorDecoder {
  onChar: ((ch: string) => void) | null = null;
  quality = 0;
  /** Print only above this FEC confidence (0–100, fldigi's "FEC" figure). */
  squelch = 45;
  private center: number;
  private ts: number; private bw: number; private SR: number;
  private rp = 0;
  private lpTaps: Float64Array; private lpRe: Float64Array; private lpIm: Float64Array; private lpPos = 0;
  private mixPh = 0; private pathPh: Float64Array;
  private lotone: number; private numbins: number;
  // one sliding DFT per path
  private dRe: Float64Array[]; private dIm: Float64Array[]; private dPtr = 0;
  private bRe: Float64Array[]; private bIm: Float64Array[]; private vr: Float64Array; private vi: Float64Array; private k2 = 1;
  private pipe: Float64Array[]; private pipePtr = 0; private twosym: number;
  private syncCounter = 0; private syncFilt: number[] | null = null;
  private prev1 = 0; private prev2 = 0;
  private inlv = new Interleave(4, 10, false); private vit = new Viterbi(45);
  private symCounter = 0; private pair: [number, number] = [128, 128];
  private datashreg = 1; private fec = 0;
  constructor(centerHz: number, private rate: number, public mode: ThorMode) {
    this.center = centerHz;
    this.SR = mode.sr; this.ts = toneSpacing(mode); this.bw = NT * this.ts;
    const basetone = Math.floor(BASEF * mode.symlen / mode.sr + 0.5);
    this.lotone = basetone - EXTONES * mode.ds;
    const hitone = basetone + NT * mode.ds + EXTONES * mode.ds;
    this.numbins = hitone - this.lotone;
    const N = mode.symlen, K1 = 0.99999999999;
    this.vr = new Float64Array(this.numbins); this.vi = new Float64Array(this.numbins);
    for (let b = 0; b < this.numbins; b++) { const phi = 2 * Math.PI * (this.lotone + b) / N; this.vr[b] = K1 * Math.cos(phi); this.vi[b] = K1 * Math.sin(phi); }
    for (let i = 0; i < N; i++) this.k2 *= K1;
    this.dRe = Array.from({ length: PATHS }, () => new Float64Array(N)); this.dIm = Array.from({ length: PATHS }, () => new Float64Array(N));
    this.bRe = Array.from({ length: PATHS }, () => new Float64Array(this.numbins)); this.bIm = Array.from({ length: PATHS }, () => new Float64Array(this.numbins));
    this.pathPh = new Float64Array(PATHS);
    this.twosym = 2 * N;
    this.pipe = Array.from({ length: this.twosym }, () => new Float64Array(PATHS * this.numbins));
    const taps = 127, fc = (this.bw / 2 + EXTONES * this.ts) / this.SR;
    this.lpTaps = new Float64Array(taps);
    for (let i = 0; i < taps; i++) { const m = i - (taps - 1) / 2; const s = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m); this.lpTaps[i] = s * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (taps - 1))); }
    this.lpRe = new Float64Array(taps); this.lpIm = new Float64Array(taps);
  }
  get freq() { return this.center; }
  setFreq(hz: number) { this.center = hz; }

  process(x: Float32Array) {
    const ratio = this.rate / this.SR;
    for (; this.rp < x.length; this.rp += ratio) {
      const k = Math.floor(this.rp), f = this.rp - k;
      const a = x[k], b = k + 1 < x.length ? x[k + 1] : a;
      this.sample(a * (1 - f) + b * f);
    }
    this.rp -= x.length;
  }

  private sample(v: number) {
    const { mode } = this, N = mode.symlen;
    this.mixPh -= 2 * Math.PI * this.center / this.SR; if (this.mixPh < -Math.PI) this.mixPh += 2 * Math.PI;
    const T = this.lpTaps.length;
    this.lpRe[this.lpPos] = v * Math.cos(this.mixPh); this.lpIm[this.lpPos] = v * Math.sin(this.mixPh);
    this.lpPos = (this.lpPos + 1) % T;
    let zr = 0, zi = 0;
    for (let i = 0, j = this.lpPos; i < T; i++, j = (j + 1) % T) { zr += this.lpTaps[i] * this.lpRe[j]; zi += this.lpTaps[i] * this.lpIm[j]; }
    zr *= 2; zi *= 2;
    const vec = this.pipe[this.pipePtr];
    for (let k = 0; k < PATHS; k++) {
      // up so the lowest tone's edge sits at 1500 Hz, each path a fifth of a bin lower than the last
      this.pathPh[k] += 2 * Math.PI * (BASEF + this.bw / 2 - (this.SR / N) * (k / PATHS)) / this.SR;
      if (this.pathPh[k] > Math.PI) this.pathPh[k] -= 2 * Math.PI;
      const c = Math.cos(this.pathPh[k]), s = Math.sin(this.pathPh[k]);
      const ur = zr * c - zi * s, ui = zr * s + zi * c;
      const dR = this.dRe[k], dI = this.dIm[k];
      const dr = ur - this.k2 * dR[this.dPtr], di = ui - this.k2 * dI[this.dPtr];
      dR[this.dPtr] = ur; dI[this.dPtr] = ui;
      const bR = this.bRe[k], bI = this.bIm[k];
      for (let b = 0; b < this.numbins; b++) {
        const br = bR[b] + dr, bi = bI[b] + di;
        bR[b] = br * this.vr[b] - bi * this.vi[b]; bI[b] = br * this.vi[b] + bi * this.vr[b];
        vec[b * PATHS + k] = Math.hypot(bR[b], bI[b]);
      }
    }
    this.dPtr = (this.dPtr + 1) % N;
    if (--this.syncCounter <= 0) { this.syncCounter = N; this.symbol(vec); }
    this.pipePtr = (this.pipePtr + 1) % this.twosym;
  }

  private symbol(vec: Float64Array) {
    const nb = PATHS * this.numbins;
    let avg = 0, mx = 0, cur = 0;
    for (let i = 0; i < nb; i++) { avg += vec[i]; if (vec[i] > mx) { mx = vec[i]; cur = i; } }
    avg = Math.max(1e-10, avg / nb);
    const staticBurst = mx / avg < 1.2;
    // IFK+: the step from the last tone is the nibble (+2)
    let fdiff = (cur - this.prev1) / PATHS / this.mode.ds;
    const outOfRange = Math.abs(fdiff) > 17;
    let c = Math.floor(fdiff + 0.5) - 2;
    if (c < 0) c += NT;
    const syms = staticBurst || outOfRange ? [128, 128, 128, 128] : [(c >> 3) & 1, (c >> 2) & 1, (c >> 1) & 1, c & 1].map((b) => (b ? 255 : 0));
    this.inlv.symbols(syms);
    for (const s of syms) this.decodePair(s);
    // timing (fldigi synchronize)
    if (!staticBurst && cur !== this.prev1 && this.prev1 !== this.prev2) {
      let syn = -1, best = 0;
      for (let i = 0, j = this.pipePtr; i < this.twosym; i++, j = (j + 1) % this.twosym) { const val = this.pipe[j][this.prev1]; if (val > best) { best = val; syn = i; } }
      if (!this.syncFilt) this.syncFilt = new Array(8).fill(syn); else { this.syncFilt.shift(); this.syncFilt.push(syn); }
      const f = this.syncFilt.reduce((a, b) => a + b, 0) / 8;
      this.syncCounter += Math.floor((f - this.mode.symlen) / NT + 0.5);
    }
    this.prev2 = this.prev1; this.prev1 = cur;
    fdiff = 0;
  }

  private decodePair(sym: number) {
    this.pair = [this.pair[1], sym];
    this.symCounter = this.symCounter ? 0 : 1;
    if (this.symCounter) return;
    const r = this.vit.decode(this.pair[0], this.pair[1]);
    if (!r) return;
    // fldigi's FEC confidence
    if (r.metric < 255 / 2) this.fec -= 2 + this.fec / 2; else this.fec += 2;
    this.fec = Math.max(0, Math.min(100, this.fec));
    this.quality = this.fec / 100;
    this.datashreg = ((this.datashreg << 1) | r.bit) >>> 0;
    if ((this.datashreg & 7) === 1) {
      const c = VARIDEC.get(this.datashreg >>> 1);
      this.datashreg = 1;
      if (c === undefined || c === 0 || !this.onChar || this.fec < this.squelch) return; // secondary text or noise
      if (c === 10 || (c < 32 && c !== 13)) return;
      this.onChar(c === 13 ? '\n' : String.fromCharCode(c));
    }
    if (this.datashreg > 0xfffff) this.datashreg = 1;
  }
}
