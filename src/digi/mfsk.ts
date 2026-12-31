// MFSK16 and MFSK32 (Nino Porcino IZ8BLY's MFSK, as in fldigi): 16 tones, 15.625 or 31.25 baud; each character in
// IZ8BLY's varicode, a rate-1/2 K=7 convolutional code (NASA polynomials 0x6d, 0x4f), 4 bits a symbol through a
// diagonal interleaver (depth 10) and Gray coding. The usual NBEMS modes with flmsg (MFSK32 for emergency traffic).
//
// A TypeScript port of fldigi's src/mfsk/mfsk.cxx, interleave.cxx, mfskvaricode.cxx and filters/viterbi.cxx
// (GPL-3.0, Copyright (C) Dave Freese W1HKJ and the fldigi developers). The receiver keeps fldigi's design: a sliding
// DFT over one symbol for each tone, symbol timing from where the last tone peaked, soft decisions, Viterbi with a
// 45-bit traceback. The front end (a complex mixer and low-pass instead of fldigi's Hilbert and band-pass filters)
// and the AFC are DitDahDeck's own. Pictures (MFSKpic) aren't supported.
const SR = 8000;
export interface MfskMode { name: 'MFSK16' | 'MFSK32'; symlen: number; basetone: number; tones: number; depth: number; preamble: number }
export const MFSK_MODES: Record<string, MfskMode> = {
  MFSK16: { name: 'MFSK16', symlen: 512, basetone: 64, tones: 16, depth: 10, preamble: 107 },
  MFSK32: { name: 'MFSK32', symlen: 256, basetone: 32, tones: 16, depth: 10, preamble: 107 },
};
const SYMBITS = 4, K = 7, POLY1 = 0x6d, POLY2 = 0x4f;

// IZ8BLY's varicode (fldigi mfskvaricode.cxx varidecode[]): each character's code, trailing "00" included.
export const MFSK_VARICODE = [
  0x75C, 0x760, 0x768, 0x76C, 0x770, 0x774, 0x778, 0x77C, 0x0A8, 0x780, 0x7A0, 0x7A8, 0x7AC, 0x0AC, 0x7B0, 0x7B4,
  0x7B8, 0x7BC, 0x7C0, 0x7D0, 0x7D4, 0x7D8, 0x7DC, 0x7E0, 0x7E8, 0x7EC, 0x7F0, 0x7F4, 0x7F8, 0x7FC, 0x800, 0xA00,
  0x004, 0x1C0, 0x1FC, 0x2D8, 0x2A8, 0x2A0, 0x200, 0x1BC, 0x1F4, 0x1F0, 0x2B4, 0x1E0, 0x0A0, 0x1D8, 0x1D4, 0x1E8,
  0x0E0, 0x0F0, 0x140, 0x154, 0x174, 0x160, 0x16C, 0x1A0, 0x180, 0x1AC, 0x1EC, 0x1F8, 0x2C0, 0x1DC, 0x2BC, 0x1D0,
  0x280, 0x0BC, 0x100, 0x0D4, 0x0DC, 0x0B8, 0x0F8, 0x150, 0x158, 0x0C0, 0x1B4, 0x17C, 0x0F4, 0x0E8, 0x0FC, 0x0D0,
  0x0EC, 0x1B0, 0x0D8, 0x0B4, 0x0B0, 0x15C, 0x1A8, 0x168, 0x170, 0x178, 0x1B8, 0x2E8, 0x2D0, 0x2EC, 0x2D4, 0x2B0,
  0x2AC, 0x014, 0x060, 0x038, 0x034, 0x008, 0x050, 0x058, 0x030, 0x018, 0x080, 0x070, 0x02C, 0x040, 0x01C, 0x010,
  0x054, 0x078, 0x020, 0x028, 0x00C, 0x03C, 0x06C, 0x068, 0x074, 0x05C, 0x07C, 0x2DC, 0x2B8, 0x2E0, 0x2F0, 0xA80,
  0xAA0, 0xAA8, 0xAAC, 0xAB0, 0xAB4, 0xAB8, 0xABC, 0xAC0, 0xAD0, 0xAD4, 0xAD8, 0xADC, 0xAE0, 0xAE8, 0xAEC, 0xAF0,
  0xAF4, 0xAF8, 0xAFC, 0xB00, 0xB40, 0xB50, 0xB54, 0xB58, 0xB5C, 0xB60, 0xB68, 0xB6C, 0xB70, 0xB74, 0xB78, 0xB7C,
  0x2F4, 0x2F8, 0x2FC, 0x300, 0x340, 0x350, 0x354, 0x358, 0x35C, 0x360, 0x368, 0x36C, 0x370, 0x374, 0x378, 0x37C,
  0x380, 0x3A0, 0x3A8, 0x3AC, 0x3B0, 0x3B4, 0x3B8, 0x3BC, 0x3C0, 0x3D0, 0x3D4, 0x3D8, 0x3DC, 0x3E0, 0x3E8, 0x3EC,
  0x3F0, 0x3F4, 0x3F8, 0x3FC, 0x400, 0x500, 0x540, 0x550, 0x554, 0x558, 0x55C, 0x560, 0x568, 0x56C, 0x570, 0x574,
  0x578, 0x57C, 0x580, 0x5A0, 0x5A8, 0x5AC, 0x5B0, 0x5B4, 0x5B8, 0x5BC, 0x5C0, 0x5D0, 0x5D4, 0x5D8, 0x5DC, 0x5E0,
  0x5E8, 0x5EC, 0x5F0, 0x5F4, 0x5F8, 0x5FC, 0x600, 0x680, 0x6A0, 0x6A8, 0x6AC, 0x6B0, 0x6B4, 0x6B8, 0x6BC, 0x6C0,
  0x6D0, 0x6D4, 0x6D8, 0x6DC, 0x6E0, 0x6E8, 0x6EC, 0x6F0, 0x6F4, 0x6F8, 0x6FC, 0x700, 0x740, 0x750, 0x754, 0x758,
];
const VARIDEC = new Map(MFSK_VARICODE.map((v, i) => [v, i]));
export const variBits = (c: number) => MFSK_VARICODE[c & 255].toString(2);

const parity = (x: number) => { let p = 0; while (x) { p ^= x & 1; x >>= 1; } return p; };
const OUT = Array.from({ length: 1 << K }, (_, i) => parity(POLY1 & i) | (parity(POLY2 & i) << 1));
// fldigi's names are swapped: its "grayencode" is the inverse Gray code, "graydecode" the Gray code.
export const grayEncode = (d: number) => { let b = d; for (let s = 1; s < 8; s++) b ^= d >> s; return b & 255; };
export const grayDecode = (d: number) => d ^ (d >> 1);

/** fldigi's interleave: `size` bits, `depth` diagonal stages. */
export class Interleave {
  private t: Uint8Array;
  constructor(private size: number, private depth: number, private fwd: boolean) { this.t = new Uint8Array(size * size * depth).fill(fwd ? 0 : 128); }
  symbols(s: Uint8Array | number[]) {
    const { size, t } = this;
    for (let k = 0; k < this.depth; k++) {
      const b = k * size * size;
      for (let i = 0; i < size; i++) for (let j = 0; j < size - 1; j++) t[b + i * size + j] = t[b + i * size + j + 1];
      for (let i = 0; i < size; i++) t[b + i * size + size - 1] = s[i];
      for (let i = 0; i < size; i++) s[i] = this.fwd ? t[b + i * size + size - i - 1] : t[b + i * size + i];
    }
  }
  bits(v: number): number {
    const s = Array.from({ length: this.size }, (_, i) => (v >> (this.size - i - 1)) & 1);
    this.symbols(s);
    return s.reduce((a, b) => (a << 1) | b, 0);
  }
}

/** fldigi's Viterbi decoder (soft symbols 0..255, 128 = no information), one bit out per pair once primed. */
export class Viterbi {
  private static PATHMEM = 256;
  private ns = 1 << (K - 1);
  private metrics = Array.from({ length: Viterbi.PATHMEM }, () => new Int32Array(1 << (K - 1)));
  private history = Array.from({ length: Viterbi.PATHMEM }, () => new Int32Array(1 << (K - 1)));
  private seq = new Int32Array(Viterbi.PATHMEM);
  private ptr = 0;
  constructor(private traceback = 45) {}
  /** Feed a pair of soft symbols; returns the decoded bit and its metric, or null. */
  decode(s0: number, s1: number): { bit: number; metric: number } | null {
    const P = Viterbi.PATHMEM, cur = this.ptr, prev = (cur - 1 + P) % P;
    const m0 = (v: number) => 128 - v, m1 = (v: number) => v - 128;
    const met = [m0(s1) + m0(s0), m0(s1) + m1(s0), m1(s1) + m0(s0), m1(s1) + m1(s0)];
    const pm = this.metrics[prev], cm = this.metrics[cur], ch = this.history[cur];
    for (let n = 0; n < this.ns; n++) {
      const s0n = n, s1n = n + this.ns, p0 = s0n >> 1, p1 = s1n >> 1;
      const a = pm[p0] + met[OUT[s0n]], b = pm[p1] + met[OUT[s1n]];
      if (a > b) { cm[n] = a; ch[n] = p0; } else { cm[n] = b; ch[n] = p1; }
    }
    this.ptr = (this.ptr + 1) % P;
    if (cm[0] > 0x3fffffff) for (const r of this.metrics) for (let j = 0; j < this.ns; j++) r[j] -= 0x3fffffff;
    if (cm[0] < -0x3fffffff) for (const r of this.metrics) for (let j = 0; j < this.ns; j++) r[j] += 0x3fffffff;
    // traceback, one bit at a time (chunk size 1)
    let p = (this.ptr - 1 + P) % P, best = -Infinity, bs = 0;
    for (let i = 0; i < this.ns; i++) if (this.metrics[p][i] > best) { best = this.metrics[p][i]; bs = i; }
    this.seq[p] = bs;
    for (let i = 0; i < this.traceback; i++) { const q = (p - 1 + P) % P; this.seq[q] = this.history[p][this.seq[p]]; p = q; }
    const m1st = this.metrics[p][this.seq[p]];
    const bit = this.seq[p] & 1;
    p = (p + 1) % P;
    return { bit, metric: this.metrics[p][this.seq[p]] - m1st };
  }
}

/** The convolutional encoder: one bit in, two out (poly 1 first). */
export class ConvEncoder { private sh = 0; encode(bit: number) { this.sh = ((this.sh << 1) | (bit ? 1 : 0)) & ((1 << K) - 1); return OUT[this.sh]; } }

// ---------------- transmit ----------------
/** The audio for `text`, the band's centre at `centerHz` (fldigi's frequency for MFSK is the middle of the tones). */
export function encodeMfsk(text: string, mode: MfskMode, centerHz: number, sampleRate: number, amp = 0.8): Float32Array {
  const ts = SR / mode.symlen, bw = (mode.tones - 1) * ts;
  const enc = new ConvEncoder(), inlv = new Interleave(SYMBITS, mode.depth, true);
  const syms: number[] = [];
  let sh = 0, st = 0;
  const pushBits = (data: number, send: boolean) => {
    for (let i = 0; i < 2; i++) {
      sh = (sh << 1) | ((data >> i) & 1); st++;
      if (st === SYMBITS) { const v = inlv.bits(sh); if (send) syms.push(v); sh = 0; st = 0; }
    }
  };
  const bit = (b: number) => pushBits(enc.encode(b), true);
  const char = (c: number) => { for (const b of variBits(c)) bit(Number(b)); };
  // clearbits: fill the interleaver without sending, then the preamble of zeros
  { const d = enc.encode(0); for (let k = 0; k < mode.preamble; k++) pushBits(d, false); }
  for (let i = 0; i < Math.trunc(mode.preamble / 3); i++) bit(0);
  char(13); char(2); char(13);                      // CR STX CR
  for (const ch of text) char(ch.charCodeAt(0) & 255);
  char(13); char(4); char(13);                      // CR EOT CR
  bit(1); for (let i = 0; i < mode.preamble; i++) bit(0); // flush the far end's varicode decoder, encoder and interleaver
  // continuous-phase tones at 8 kHz, then resampled
  const n8 = syms.length * mode.symlen, x = new Float32Array(n8);
  const fLow = centerHz - bw / 2;
  let ph = 0, k = 0;
  for (const s of syms) {
    const tone = grayEncode(s & (mode.tones - 1)), inc = 2 * Math.PI * (fLow + tone * ts) / SR;
    for (let i = 0; i < mode.symlen; i++) { x[k++] = Math.cos(ph); ph -= inc; if (ph < 0) ph += 2 * Math.PI; }
  }
  const ratio = sampleRate / SR, out = new Float32Array(Math.floor(n8 * ratio));
  for (let i = 0; i < out.length; i++) { const p = i / ratio, j = Math.floor(p), f = p - j; out[i] = amp * ((x[j] ?? 0) * (1 - f) + (x[j + 1] ?? 0) * f); }
  // 20 ms ramps, so the start and end don't click
  const r = Math.min(out.length / 2, Math.round(0.02 * sampleRate));
  for (let i = 0; i < r; i++) { const g = i / r; out[i] *= g; out[out.length - 1 - i] *= g; }
  return out;
}

// ---------------- receive ----------------
/** A streaming MFSK16/32 receiver: feed audio at `rate`; characters come out through onChar. */
export class MfskDecoder {
  onChar: ((ch: string) => void) | null = null;
  quality = 0;
  afc = true;
  /** Print only above this Viterbi metric. */
  squelch = 115;
  private center: number;
  private ts: number; private bw: number;
  private rp = 0;
  // front end
  private lpTaps: Float64Array; private lpRe: Float64Array; private lpIm: Float64Array; private lpPos = 0;
  private mixPh = 0; private upPh = 0;
  // sliding DFT
  private dRe: Float64Array; private dIm: Float64Array; private dPtr = 0;
  private bRe: Float64Array; private bIm: Float64Array; private vr: Float64Array; private vi: Float64Array; private k2 = 1;
  // pipe of bins over 2 symbols
  private pipe: Float64Array[]; private pipePtr = 0;
  private syncCounter = 0; private syncFilt: number[] = []; private syncFiltFull = false;
  private cur = 0; private prev1 = 0; private prev2 = 0;
  private inlv: Interleave; private vit = new Viterbi(45);
  private symCounter = 0; private pair: [number, number] = [128, 128];
  private met = 0; private datashreg = 1; private freqErr = 0;
  private prevVec: [number, number] = [0, 0];
  constructor(centerHz: number, private rate: number, public mode: MfskMode) {
    this.center = centerHz;
    this.ts = SR / mode.symlen; this.bw = (mode.tones - 1) * this.ts;
    const N = mode.symlen, nb = mode.tones;
    this.dRe = new Float64Array(N); this.dIm = new Float64Array(N);
    this.bRe = new Float64Array(nb); this.bIm = new Float64Array(nb);
    const K1 = 0.99999999999;
    this.vr = new Float64Array(nb); this.vi = new Float64Array(nb);
    for (let t = 0; t < nb; t++) { const phi = 2 * Math.PI * (mode.basetone + t) / N; this.vr[t] = K1 * Math.cos(phi); this.vi[t] = K1 * Math.sin(phi); }
    for (let i = 0; i < N; i++) this.k2 *= K1;
    this.pipe = Array.from({ length: 2 * N }, () => new Float64Array(2 * nb));
    this.inlv = new Interleave(SYMBITS, mode.depth, false);
    // low-pass (windowed sinc) for the baseband: half the bandwidth plus two tone spacings
    const taps = 127, fc = (this.bw / 2 + 2 * this.ts) / SR;
    this.lpTaps = new Float64Array(taps);
    for (let i = 0; i < taps; i++) { const m = i - (taps - 1) / 2; const sinc = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m); this.lpTaps[i] = sinc * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (taps - 1))); }
    this.lpRe = new Float64Array(taps); this.lpIm = new Float64Array(taps);
  }
  get freq() { return this.center; }
  setFreq(hz: number) { this.center = hz; this.freqErr = 0; }

  process(x: Float32Array) {
    const ratio = this.rate / SR;
    for (; this.rp < x.length; this.rp += ratio) {
      const k = Math.floor(this.rp), f = this.rp - k;
      const a = x[k], b = k + 1 < x.length ? x[k + 1] : a;
      this.sample(a * (1 - f) + b * f);
    }
    this.rp -= x.length;
  }

  private sample(v: number) {
    const { mode } = this;
    // to baseband around the centre, low-pass, then up so the lowest tone lands on the DFT's first bin
    this.mixPh -= 2 * Math.PI * this.center / SR; if (this.mixPh < -Math.PI) this.mixPh += 2 * Math.PI;
    const T = this.lpTaps.length;
    this.lpRe[this.lpPos] = v * Math.cos(this.mixPh); this.lpIm[this.lpPos] = v * Math.sin(this.mixPh);
    this.lpPos = (this.lpPos + 1) % T;
    let zr = 0, zi = 0;
    for (let i = 0, j = this.lpPos; i < T; i++, j = (j + 1) % T) { zr += this.lpTaps[i] * this.lpRe[j]; zi += this.lpTaps[i] * this.lpIm[j]; }
    zr *= 2; zi *= 2;
    this.upPh += 2 * Math.PI * (this.ts * mode.basetone + this.bw / 2) / SR; if (this.upPh > Math.PI) this.upPh -= 2 * Math.PI;
    const cu = Math.cos(this.upPh), su = Math.sin(this.upPh);
    const ur = zr * cu - zi * su, ui = zr * su + zi * cu;
    // sliding DFT (fldigi's sfft)
    const dr = ur - this.k2 * this.dRe[this.dPtr], di = ui - this.k2 * this.dIm[this.dPtr];
    this.dRe[this.dPtr] = ur; this.dIm[this.dPtr] = ui;
    this.dPtr = (this.dPtr + 1) % mode.symlen;
    const vec = this.pipe[this.pipePtr];
    for (let t = 0; t < mode.tones; t++) {
      const br = this.bRe[t] + dr, bi = this.bIm[t] + di;
      this.bRe[t] = br * this.vr[t] - bi * this.vi[t]; this.bIm[t] = br * this.vi[t] + bi * this.vr[t];
      vec[2 * t] = this.bRe[t]; vec[2 * t + 1] = this.bIm[t];
    }
    if (--this.syncCounter <= 0) {
      this.syncCounter = mode.symlen;
      this.symbol(vec);
    }
    this.pipePtr = (this.pipePtr + 1) % (2 * mode.symlen);
  }

  private symbol(vec: Float64Array) {
    const { mode } = this, nt = mode.tones;
    const mag = new Float64Array(nt);
    let sum = 0, mx = 0, cur = 0, burst = 0;
    for (let t = 0; t < nt; t++) { mag[t] = Math.hypot(vec[2 * t], vec[2 * t + 1]); sum += mag[t]; if (mag[t] > mx) { mx = mag[t]; cur = t; } }
    const avg = Math.max(1e-20, sum / nt);
    for (let t = 0; t < nt; t++) if (mag[t] > 2 * avg) burst++;
    const staticBurst = burst === nt;
    // soft decisions (fldigi softdecode, without its CWI counters)
    const b = new Float64Array(SYMBITS);
    for (let t = 0; t < nt; t++) {
      const j = grayDecode(t), m = t === cur ? 2 * mag[t] : mag[t];
      for (let k = 0; k < SYMBITS; k++) b[k] += (j & (1 << (SYMBITS - k - 1))) ? m : -m;
    }
    const s = Math.max(sum, 1e-10);
    const syms = Array.from(b, (x) => (staticBurst ? 128 : Math.max(0, Math.min(255, Math.trunc(128 + (x / s) * 256)))));
    this.inlv.symbols(syms);
    for (const sym of syms) this.decodeSymbol(sym);
    // symbol timing: where the previous tone peaked over the last two symbols
    if (cur !== this.prev1 && this.prev1 !== this.prev2) {
      let syn = -1, best = 0;
      for (let i = 0, j = this.pipePtr; i < 2 * mode.symlen; i++, j = (j + 1) % (2 * mode.symlen)) {
        const p = this.pipe[j], v = Math.hypot(p[2 * this.prev1], p[2 * this.prev1 + 1]);
        if (v > best) { best = v; syn = i; }
      }
      // fldigi's Cmovavg(8)
      if (!this.syncFiltFull) { this.syncFilt = new Array(8).fill(syn); this.syncFiltFull = true; }
      else { this.syncFilt.shift(); this.syncFilt.push(syn); }
      const f = this.syncFilt.reduce((a, c) => a + c, 0) / 8;
      this.syncCounter += Math.floor((f - mode.symlen) / nt + 0.5);
    }
    // AFC: the phase advance of a held tone over one sample says how far off it is
    if (this.afc && !staticBurst && cur === this.prev1 && mx / avg > 3) {
      const pv = this.pipePtr === 0 ? this.pipe[2 * mode.symlen - 1] : this.pipe[this.pipePtr - 1];
      const ar = pv[2 * cur], ai = pv[2 * cur + 1], cr = vec[2 * cur], ci = vec[2 * cur + 1];
      const f = Math.atan2(ar * ci - ai * cr, ar * cr + ai * ci) * SR / (2 * Math.PI);
      const f1 = this.ts * (mode.basetone + cur);
      if (Math.abs(f1 - f) < this.ts / 4) { this.freqErr = this.freqErr + (f1 - f - this.freqErr) / 32; this.center -= this.freqErr / 8; }
    }
    this.quality = Math.max(0, Math.min(1, (this.met - 90) / 100));
    this.prev2 = this.prev1; this.prev1 = cur;
    this.prevVec = [vec[2 * cur], vec[2 * cur + 1]];
  }

  private decodeSymbol(sym: number) {
    this.pair = [this.pair[1], sym];
    this.symCounter = this.symCounter ? 0 : 1;
    if (this.symCounter) return;
    const r = this.vit.decode(this.pair[0], this.pair[1]);
    if (!r) return;
    this.met = this.met + (r.metric - this.met) / 50;
    this.datashreg = ((this.datashreg << 1) | r.bit) >>> 0;
    if ((this.datashreg & 7) === 1) {
      const c = VARIDEC.get(this.datashreg >>> 1);
      this.datashreg = 1;
      if (c !== undefined && c !== 0 && this.onChar) {
        if (this.met < this.squelch) return; // noise (the decoder's metric sits near 90 on noise, 150+ on a signal)
        if (c === 2 || c === 4) return; // STX, EOT
        if (c === 10 || (c < 32 && c !== 13)) return; // CR already gave a new line; other control characters aren't text
        this.onChar(c === 13 ? '\n' : String.fromCharCode(c));
      }
    }
    if (this.datashreg > 0xfffff) this.datashreg = 1; // noise: never a code this long
  }
}
