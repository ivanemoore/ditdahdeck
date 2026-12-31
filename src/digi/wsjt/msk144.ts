// MSK144: the meteor-scatter mode of WSJT-X (K1JT, K9AN), for 6 m and 2 m. A 72 ms frame of 144 bits (two 8-bit sync
// words and a (128,90) LDPC codeword carrying FT8's 77-bit message and a 13-bit CRC), sent as MSK at 2000 baud
// (1000 and 2000 Hz tones around 1500 Hz), repeated for the whole transmission. Meteor pings last from tens of
// milliseconds to seconds, so the receiver looks at every 0.6 s block, half a block apart.
//
// A TypeScript port of WSJT-X's lib/mskrtd.f90, msk144spd.f90, msk144sync.f90, msk144_freq_search.f90,
// msk144decodeframe.f90, bpdecode128_90.f90, analytic.f90, tweak1.f90, chkcrc13a.f90, encode_128_90.f90 and
// genmsk_128_90.f90 (GPL-3.0, Copyright (C) Joe Taylor K1JT and the WSJT Development Group). Short messages (MSK40)
// and the receive equalizer's training aren't ported. Checked against WSJT-X's own decoder on msk144sim's output
// (tests/msk144.ts).
import { fftComplex } from './fft';
import { pack77 } from './pack_jt77';
import { unpack77 } from './unpack_jt77';
import type { HashCallBook } from './hashcall';
import { GEN_HEX, MN, NM, NRW } from './ldpc128_90';

export const MSK_RATE = 12000;
export const MSK_BLOCK = 7168;        // samples analysed at a time (0.597 s)
export const MSK_STEP = MSK_BLOCK / 2; // how often (0.299 s)
const NSPM = 864;                     // samples per 72 ms frame
const NFFT1 = 8192;
const N = 128, K = 90, M = N - K;
const S8 = [0, 1, 1, 1, 0, 0, 1, 0];

// ---------------- CRC-13 and the (128,90) code ----------------
/** WSJT-X's augmented CRC over the 77 message bits padded to 96 (as boost::augmented_crc on 12 bytes). */
export function crc13(bits77: ArrayLike<number>): number {
  const poly = 0x15d7;
  let crc = 0;
  for (let i = 0; i < 96; i++) {
    const b = i < 77 ? bits77[i] & 1 : 0;
    crc = (crc & 0x1000) ? ((crc << 1) | b) ^ poly : (crc << 1) | b;
    crc &= 0x1fff;
  }
  return crc;
}
let GEN: Uint8Array[] | null = null;
function gen(): Uint8Array[] {
  if (GEN) return GEN;
  GEN = GEN_HEX.map((h) => {
    const row = new Uint8Array(K);
    for (let j = 0; j < 23; j++) {
      const v = parseInt(h[j], 16), nb = j === 22 ? 2 : 4;
      for (let jj = 0; jj < nb; jj++) row[j * 4 + jj] = (v >> (3 - jj)) & 1;
    }
    return row;
  });
  return GEN;
}
/** 77 message bits → the 128-bit codeword (message, CRC-13, 38 parity bits). */
export function encode128_90(msg77: ArrayLike<number>): Uint8Array {
  const m = new Uint8Array(K);
  for (let i = 0; i < 77; i++) m[i] = msg77[i] & 1;
  const c = crc13(m);
  for (let i = 0; i < 13; i++) m[77 + i] = (c >> (12 - i)) & 1;
  const cw = new Uint8Array(N);
  cw.set(m);
  const g = gen();
  for (let i = 0; i < M; i++) { let s = 0; for (let j = 0; j < K; j++) s += m[j] & g[i][j]; cw[K + i] = s & 1; }
  return cw;
}
const crcOk = (dec: ArrayLike<number>) => { let r = 0; for (let i = 0; i < 13; i++) r = (r << 1) | dec[77 + i]; return r === crc13(dec); };

/** WSJT-X's piecewise-linear atanh (platanh.f90). */
function platanh(x: number): number {
  const s = x < 0 ? -1 : 1, z = Math.abs(x);
  if (z <= 0.664) return x / 0.83;
  if (z <= 0.9217) return s * (z - 0.4064) / 0.322;
  if (z <= 0.9951) return s * (z - 0.8378) / 0.0524;
  if (z <= 0.9998) return s * (z - 0.9914) / 0.0012;
  return s * 7;
}
/** Belief-propagation decoder for the (128,90) code: the 77 message bits and the hard errors, or null. */
export function bpdecode128_90(llr: Float64Array, maxIter = 10): { msg77: Uint8Array; hardErrors: number } | null {
  const tov = Array.from({ length: N }, () => new Float64Array(3));
  const toc = Array.from({ length: M }, () => new Float64Array(11));
  const tanhtoc = Array.from({ length: M }, () => new Float64Array(11));
  for (let j = 0; j < M; j++) for (let i = 0; i < NRW[j]; i++) toc[j][i] = llr[NM[j][i] - 1];
  const zn = new Float64Array(N), cw = new Uint8Array(N);
  let ncnt = 0, nclast = 0;
  for (let iter = 0; iter <= maxIter; iter++) {
    for (let i = 0; i < N; i++) zn[i] = llr[i] + tov[i][0] + tov[i][1] + tov[i][2];
    for (let i = 0; i < N; i++) cw[i] = zn[i] > 0 ? 1 : 0;
    let ncheck = 0;
    for (let j = 0; j < M; j++) { let s = 0; for (let i = 0; i < NRW[j]; i++) s += cw[NM[j][i] - 1]; if (s & 1) ncheck++; }
    if (ncheck === 0) {
      const dec = cw.subarray(0, K);
      if (crcOk(dec)) {
        let hard = 0;
        for (let i = 0; i < N; i++) if ((2 * cw[i] - 1) * llr[i] < 0) hard++;
        return { msg77: cw.slice(0, 77), hardErrors: hard };
      }
    }
    if (iter > 0) {
      const nd = ncheck - nclast;
      ncnt = nd < 0 ? 0 : ncnt + 1;
      if (ncnt >= 3 && iter >= 5 && ncheck > 10) return null;
    }
    nclast = ncheck;
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < NRW[j]; i++) {
        const ibj = NM[j][i] - 1;
        let t = zn[ibj];
        for (let kk = 0; kk < 3; kk++) if (MN[ibj][kk] === j + 1) t -= tov[ibj][kk];
        toc[j][i] = t;
      }
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < 11; i++) tanhtoc[j][i] = Math.tanh(-toc[j][i] / 2);
    for (let b = 0; b < N; b++) {
      for (let i = 0; i < 3; i++) {
        const ichk = MN[b][i] - 1;
        let t = 1;
        for (let k = 0; k < NRW[ichk]; k++) if (NM[ichk][k] !== b + 1) t *= tanhtoc[ichk][k];
        tov[b][i] = 2 * platanh(-t);
      }
    }
  }
  return null;
}

// ---------------- transmit ----------------
/** The 144 tones (0 = the lower, 1 = the upper) of a message, or null if it can't be packed. */
export function msk144Tones(msg: string): number[] | null {
  let bits: number[];
  try { bits = pack77(msg.trim().toUpperCase()); } catch { return null; }
  if (!bits || bits.length !== 77) return null;
  const cw = encode128_90(bits);
  const b = new Int8Array(144);
  for (let i = 0; i < 8; i++) { b[i] = S8[i]; b[56 + i] = S8[i]; }
  for (let i = 0; i < 48; i++) b[8 + i] = cw[i];
  for (let i = 0; i < 80; i++) b[64 + i] = cw[48 + i];
  for (let i = 0; i < 144; i++) b[i] = 2 * b[i] - 1;
  const t: number[] = new Array(144);
  for (let i = 1; i <= 72; i++) {
    t[2 * i - 2] = (b[2 * i - 1] * b[2 * i - 2] + 1) / 2;
    t[2 * i - 1] = -(b[2 * i - 1] * b[(2 * i) % 144] - 1) / 2;
  }
  return t.map((x) => 1 - x); // WSJT-X flips the polarity
}
/** The transmit audio: the frame repeated for `seconds`, continuous phase, at `rate` Hz around `audioHz` (1500). */
export function msk144Wave(msg: string, seconds: number, rate = MSK_RATE, audioHz = 1500): Float32Array | null {
  const tones = msk144Tones(msg);
  if (!tones) return null;
  const nsps = 6 * rate / MSK_RATE; // 6 samples a tone at 12 kHz
  const n = Math.floor(seconds * rate / (144 * nsps)) * 144 * nsps;
  const out = new Float32Array(n);
  const d0 = 2 * Math.PI * (audioHz - 500) / rate, d1 = 2 * Math.PI * (audioHz + 500) / rate;
  let phi = 0, k = 0;
  while (k < n) for (let i = 0; i < 144 && k < n; i++) { const d = tones[i] ? d1 : d0; for (let j = 0; j < nsps; j++) { out[k++] = Math.cos(phi); phi = (phi + d) % (2 * Math.PI); } }
  return out;
}

// ---------------- receive ----------------
interface Cx { re: Float64Array; im: Float64Array }
const cx = (n: number): Cx => ({ re: new Float64Array(n), im: new Float64Array(n) });

// The half-sine pulse and the sync word's waveform (both frames' sync words line up 336 samples apart).
const PP = Array.from({ length: 12 }, (_, i) => Math.sin(i * Math.PI / 12));
const CB: Cx = (() => {
  const s = S8.map((x) => 2 * x - 1), q = new Float64Array(42), ii = new Float64Array(42);
  for (let i = 0; i < 6; i++) q[i] = PP[6 + i] * s[0];
  for (let i = 0; i < 12; i++) { q[6 + i] = PP[i] * s[2]; q[18 + i] = PP[i] * s[4]; q[30 + i] = PP[i] * s[6]; }
  for (let i = 0; i < 12; i++) { ii[i] = PP[i] * s[1]; ii[12 + i] = PP[i] * s[3]; ii[24 + i] = PP[i] * s[5]; }
  for (let i = 0; i < 6; i++) ii[36 + i] = PP[i] * s[7];
  return { re: ii, im: q };
})();
const RCW = Array.from({ length: 12 }, (_, i) => (1 - Math.cos(i * Math.PI / 12)) / 2);

let H: Float64Array | null = null;
/** analytic.f90: the real block → its analytic signal, band-limited to 1500 ± 1100 Hz (raised-cosine edges). */
function analytic(d: Float64Array, npts: number): Cx {
  const nh = NFFT1 / 2, df = MSK_RATE / NFFT1;
  if (!H) {
    H = new Float64Array(nh + 1);
    const t = 1 / 2000, beta = 0.1;
    for (let i = 0; i <= nh; i++) {
      const f = i * df - 1500;
      let h = 1;
      if (Math.abs(f) > (1 - beta) / (2 * t) && Math.abs(f) <= (1 + beta) / (2 * t)) h = 0.5 * (1 + Math.cos((Math.PI * t / beta) * (Math.abs(f) - (1 - beta) / (2 * t))));
      else if (Math.abs(f) > (1 + beta) / (2 * t)) h = 0;
      H[i] = h;
    }
  }
  const c = cx(NFFT1), fac = 2 / NFFT1;
  for (let i = 0; i < npts; i++) c.re[i] = fac * d[i];
  fftComplex(c.re, c.im, false);
  for (let i = 0; i <= nh; i++) { c.re[i] *= H[i]; c.im[i] *= H[i]; }
  c.re[0] *= 0.5; c.im[0] *= 0.5;
  for (let i = nh + 1; i < NFFT1; i++) { c.re[i] = 0; c.im[i] = 0; }
  fftComplex(c.re, c.im, true);
  for (let i = 0; i < NFFT1; i++) { c.re[i] *= NFFT1; c.im[i] *= NFFT1; } // FFTW's inverse isn't normalized
  return c;
}

/** msk144_freq_search + msk144sync: the frequency (within ±ntol of fc) that best fits the sync words, the frames
 * averaged there, and the two best frame starts (1-based, as WSJT-X's maxloc gives them). */
function msk144sync(cdat: Cx, nframes: number, ntol: number, delf: number, mask: number[], npeaks: number, fc: number) {
  const n = nframes * NSPM, navg = mask.reduce((a, b) => a + b, 0), fac = 1 / (48 * Math.sqrt(navg));
  const lim = Math.round(ntol / delf);
  let xmax = 0, bestf = 0;
  let cs = cx(NSPM), xccs = new Float64Array(NSPM);
  const c2 = cx(n), c = cx(NSPM), ct2 = cx(2 * NSPM), xcc = new Float64Array(NSPM);
  for (let ifr = -lim; ifr <= lim; ifr++) {
    const ferr = ifr * delf;
    // tweak1: shift by -(fc+ferr)
    const dphi = Math.fround(2 * Math.PI * -(fc + ferr) / MSK_RATE);
    const wsr = Math.cos(dphi), wsi = Math.sin(dphi);
    let wr = 1, wi = 0;
    for (let i = 0; i < n; i++) {
      const nr = wr * wsr - wi * wsi; wi = wr * wsi + wi * wsr; wr = nr;
      c2.re[i] = wr * cdat.re[i] - wi * cdat.im[i]; c2.im[i] = wr * cdat.im[i] + wi * cdat.re[i];
    }
    c.re.fill(0); c.im.fill(0);
    for (let f = 0; f < nframes; f++) if (mask[f] === 1) for (let i = 0; i < NSPM; i++) { c.re[i] += c2.re[f * NSPM + i]; c.im[i] += c2.im[f * NSPM + i]; }
    ct2.re.set(c.re); ct2.re.set(c.re, NSPM); ct2.im.set(c.im); ct2.im.set(c.im, NSPM);
    let mx = 0;
    for (let ish = 0; ish < NSPM; ish++) {
      // dot_product(a, cb) = sum(conjg(a) * cb), a = ct2(1+ish:42+ish) + ct2(337+ish:378+ish)
      let sr = 0, si = 0;
      for (let k = 0; k < 42; k++) {
        const ar = ct2.re[ish + k] + ct2.re[336 + ish + k], ai = ct2.im[ish + k] + ct2.im[336 + ish + k];
        sr += ar * CB.re[k] + ai * CB.im[k]; si += ar * CB.im[k] - ai * CB.re[k];
      }
      xcc[ish] = Math.hypot(sr, si);
      if (xcc[ish] > mx) mx = xcc[ish];
    }
    const xb = mx * fac;
    if (xb > xmax) { xmax = xb; bestf = ferr; cs = { re: c.re.slice(), im: c.im.slice() }; xccs = xcc.slice(); }
  }
  const peaks: number[] = [];
  for (let p = 0; p < npeaks; p++) {
    let ic2 = 1, best = -Infinity;
    for (let i = 0; i < NSPM; i++) if (xccs[i] > best) { best = xccs[i]; ic2 = i + 1; }
    peaks.push(ic2);
    for (let i = Math.max(0, ic2 - 7); i <= Math.min(NSPM - 1, ic2 + 7); i++) xccs[i] = 0;
  }
  return { ok: xmax >= 1.3, fest: fc + bestf, c: cs, peaks };
}

/** cshift(c, k): c rotated left by k. */
function cshift(c: Cx, k: number): Cx {
  const o = cx(NSPM);
  for (let i = 0; i < NSPM; i++) { const j = (((i + k) % NSPM) + NSPM) % NSPM; o.re[i] = c.re[j]; o.im[i] = c.im[j]; }
  return o;
}

/** msk144decodeframe: one aligned frame → the message, or null. */
export function decodeFrame(c0: Cx, book?: HashCallBook): string | null {
  const c = { re: c0.re.slice(), im: c0.im.slice() };
  let ar = 0, ai = 0, br = 0, bi = 0;
  for (let k = 0; k < 42; k++) { // sum(c * conjg(cb))
    ar += c.re[k] * CB.re[k] + c.im[k] * CB.im[k]; ai += c.im[k] * CB.re[k] - c.re[k] * CB.im[k];
    br += c.re[336 + k] * CB.re[k] + c.im[336 + k] * CB.im[k]; bi += c.im[336 + k] * CB.re[k] - c.re[336 + k] * CB.im[k];
  }
  const ph = Math.atan2(ai + bi, ar + br), cr = Math.cos(ph), ci = Math.sin(ph);
  for (let i = 0; i < NSPM; i++) { const r = c.re[i], m = c.im[i]; c.re[i] = r * cr + m * ci; c.im[i] = m * cr - r * ci; }
  const sb = new Float64Array(144);
  { let s = 0; for (let k = 0; k < 6; k++) s += c.im[k] * PP[6 + k] + c.im[858 + k] * PP[k]; sb[0] = s; }
  { let s = 0; for (let k = 0; k < 12; k++) s += c.re[k] * PP[k]; sb[1] = s; }
  for (let i = 2; i <= 72; i++) {
    let s1 = 0, s2 = 0;
    const b1 = (i - 1) * 12 - 6, b2 = 6 + (i - 1) * 12 - 6; // 0-based starts
    for (let k = 0; k < 12; k++) { s1 += c.im[b1 + k] * PP[k]; s2 += c.re[b2 + k] * PP[k]; }
    sb[2 * i - 2] = s1; sb[2 * i - 1] = s2;
  }
  let bad = 0;
  for (let k = 0; k < 8; k++) { const s = 2 * S8[k] - 1; if ((sb[k] >= 0 ? 1 : -1) !== s) bad++; if ((sb[56 + k] >= 0 ? 1 : -1) !== s) bad++; }
  if (bad > 4) return null;
  let sav = 0, s2av = 0;
  for (let i = 0; i < 144; i++) { sav += sb[i]; s2av += sb[i] * sb[i]; }
  sav /= 144; s2av /= 144;
  const ssig = Math.sqrt(s2av - sav * sav);
  const llr = new Float64Array(128), g = 2 / (0.6 * 0.6);
  for (let i = 0; i < 48; i++) llr[i] = g * sb[8 + i] / ssig;
  for (let i = 0; i < 80; i++) llr[48 + i] = g * sb[64 + i] / ssig;
  const r = bpdecode128_90(llr, 10);
  if (!r || r.hardErrors >= 18) return null;
  const bits = Array.from(r.msg77);
  const n3 = (bits[71] << 2) | (bits[72] << 1) | bits[73], i3 = (bits[74] << 2) | (bits[75] << 1) | bits[76];
  if ((i3 === 0 && (n3 === 1 || n3 === 3 || n3 === 4 || n3 > 5)) || i3 === 3 || i3 > 5) return null;
  const u = unpack77(bits, book);
  return u.success ? u.msg.trim() : null;
}

const NAVPAT = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 1, 1]];
/** msk144spd: the short-ping decoder (a ping anywhere in the block, up to 3 frames around it). */
function shortPing(cbig: Cx, n: number, ntol: number, fc: number, book?: HashCallBook): { msg: string; t: number; f: number } | null {
  const NF = NSPM, df = MSK_RATE / NF;
  const nstep = Math.floor((n - NSPM) / 216);
  const detmet = new Float64Array(nstep + 1), detmet2 = new Float64Array(nstep + 1), detfer = new Float64Array(nstep + 1).fill(-999.99);
  const nfhi = Math.trunc(2 * (fc + 500)), nflo = Math.trunc(2 * (fc - 500));
  const ihlo = Math.round((nfhi - 2 * ntol) / df) + 1, ihhi = Math.round((nfhi + 2 * ntol) / df) + 1;
  const illo = Math.round((nflo - 2 * ntol) / df) + 1, ilhi = Math.round((nflo + 2 * ntol) / df) + 1;
  const i2000 = Math.round(nflo / df) + 1, i4000 = Math.round(nfhi / df) + 1;
  const t = cx(NF), spec = new Float64Array(NF + 1);
  const peak = (lo: number, hi: number) => { // 1-based window: peak, interpolated offset, peak power, ratio to the rest
    let k = lo, best = -1, sum = 0, cnt = 0;
    for (let i = lo; i <= hi; i++) { sum += spec[i]; cnt++; if (spec[i] > best) { best = spec[i]; k = i; } }
    const a = (j: number) => [t.re[j - 1], t.im[j - 1]];
    const [mr, mi] = a(k - 1), [pr, pi] = a(k + 1), [cr, ci] = a(k);
    const nr = mr - pr, ni = mi - pi, dr = 2 * cr - mr - pr, di = 2 * ci - mi - pi;
    const den = dr * dr + di * di;
    const delta = den ? -((nr * dr + ni * di) / den) : 0;
    return { k, delta, a: best, rat: best / ((sum - best) / cnt + 0.01) };
  };
  for (let istp = 1; istp <= nstep; istp++) {
    const ns = 216 * (istp - 1);
    if (ns + NSPM > n) break;
    for (let i = 0; i < NF; i++) { const r = cbig.re[ns + i], m = cbig.im[ns + i]; t.re[i] = r * r - m * m; t.im[i] = 2 * r * m; }
    for (let i = 0; i < 12; i++) { t.re[i] *= RCW[i]; t.im[i] *= RCW[i]; t.re[NF - 12 + i] *= RCW[11 - i]; t.im[NF - 12 + i] *= RCW[11 - i]; }
    fftComplex(t.re, t.im, false);
    for (let i = 0; i < NF; i++) spec[i + 1] = t.re[i] * t.re[i] + t.im[i] * t.im[i];
    const h = peak(ihlo, ihhi), l = peak(illo, ilhi);
    const ferrh = (h.k + h.delta - i4000) * df / 2, ferrl = (l.k + l.delta - i2000) * df / 2;
    detmet[istp] = Math.max(h.a, l.a);
    detmet2[istp] = Math.max(h.rat, l.rat);
    detfer[istp] = h.a >= l.a ? ferrh : ferrl;
  }
  if (nstep < 1) return null;
  const sorted = Array.from(detmet.subarray(1, nstep + 1)).sort((a, b) => a - b);
  const xmed = sorted[Math.max(0, Math.floor(nstep / 4) - 1)] || 1;
  for (let i = 1; i <= nstep; i++) detmet[i] /= xmed;
  const cands: { start: number; ferr: number }[] = [];
  const argmax = (a: Float64Array) => { let k = 1; for (let i = 2; i <= nstep; i++) if (a[i] > a[k]) k = i; return k; };
  for (let ip = 0; ip < 5; ip++) {
    const il = argmax(detmet);
    if (detmet[il] < 3) break;
    if (Math.abs(detfer[il]) <= ntol) cands.push({ start: 1 + (il - 1) * 216 + 1, ferr: detfer[il] });
    detmet[il] = 0;
  }
  if (cands.length < 3) {
    const more = 5 - cands.length;
    for (let ip = 0; ip < more; ip++) {
      const il = argmax(detmet2);
      if (detmet2[il] < 12) break;
      if (Math.abs(detfer[il]) <= ntol) cands.push({ start: 1 + (il - 1) * 216 + 1, ferr: detfer[il] });
      detmet2[il] = 0;
    }
  }
  for (const cd of cands) {
    let ib = Math.max(1, cd.start - NSPM), ie = ib - 1 + 3 * NSPM;
    if (ie > n) { ie = n; ib = ie - 3 * NSPM + 1; }
    const cdat = { re: cbig.re.slice(ib - 1, ie), im: cbig.im.slice(ib - 1, ie) };
    const fo = fc + cd.ferr;
    for (const mask of NAVPAT) {
      const s = msk144sync(cdat, 3, 8, 2, mask, 2, fo);
      if (!s.ok) continue;
      for (const pk of s.peaks) for (const d of [0, -1, 1]) {
        const ic0 = Math.min(NSPM, Math.max(1, pk + d));
        const msg = decodeFrame(cshift(s.c, ic0 - 1), book);
        if (msg) return { msg, t: (cd.start + NSPM / 2) / MSK_RATE, f: s.fest };
      }
    }
  }
  return null;
}

const AVPAT = [[1, 1, 1, 1, 0, 0, 0, 0], [0, 0, 1, 1, 1, 1, 0, 0], [1, 1, 1, 1, 1, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 0]];
const XMC = [2.0, 4.5, 2.5, 3.5];

export interface MskDecode { msg: string; snr: number; t: number; freq: number }

/** mskrtd: the real-time decoder. Feed it each 7168-sample block (12 kHz), half a block apart; it keeps the noise
 * level and the dupe check between calls, as WSJT-X does. */
export class Msk144Decoder {
  private pnoise = -1;
  private last = '';
  private lastSnr = -99;
  private tsec0 = 0;
  constructor(public opts: { rxHz: number; tol: number; depth: 1 | 2 | 3; book?: HashCallBook } = { rxHz: 1500, tol: 100, depth: 3 }) {}
  /** A new T/R period: the dupe check starts again. */
  newPeriod() { this.last = ''; this.lastSnr = -99; }
  decodeBlock(block: ArrayLike<number>, tsec: number): MskDecode | null {
    if (tsec < this.tsec0) this.newPeriod();
    const out = this.run(block, tsec);
    this.tsec0 = tsec;
    return out;
  }
  private run(block: ArrayLike<number>, tsec: number): MskDecode | null {
    const { rxHz: fc, tol: ntol, depth, book } = this.opts;
    const d = new Float64Array(NFFT1);
    let ss = 0;
    for (let i = 0; i < MSK_BLOCK; i++) { d[i] = block[i] ?? 0; ss += d[i] * d[i]; }
    const rms = Math.sqrt(ss / MSK_BLOCK);
    if (rms < 1) return null;
    for (let i = 0; i < MSK_BLOCK; i++) d[i] /= rms;
    const cdat = analytic(d, MSK_BLOCK);
    const pow: number[] = [];
    for (let f = 0; f < 8; f++) { let s = 0; for (let i = f * NSPM; i < (f + 1) * NSPM; i++) s += cdat.re[i] * cdat.re[i] + cdat.im[i] * cdat.im[i]; pow.push(s * rms * rms); }
    const pmax = Math.max(...pow), pavg = pow.reduce((a, b) => a + b, 0) / 8;
    let hit: { msg: string; t: number; f: number } | null = null;
    const sp = shortPing(cdat, 8 * NSPM, ntol, fc, book);
    if (sp) hit = { msg: sp.msg, t: tsec + sp.t, f: sp.f };
    if (!hit) {
      const npat = depth === 1 ? 0 : depth === 2 ? 2 : 4;
      const head = { re: cdat.re.subarray(0, 8 * NSPM), im: cdat.im.subarray(0, 8 * NSPM) };
      outer: for (let a = 0; a < npat; a++) {
        const mask = AVPAT[a], navg = mask.reduce((x, y) => x + y, 0);
        const s = msk144sync(head, 8, ntol, 10 / navg, mask, 2, fc);
        if (!s.ok) continue;
        for (const pk of s.peaks) for (const dd of [0, -1, 1]) {
          const ic0 = Math.min(NSPM, Math.max(1, pk + dd));
          const msg = decodeFrame(cshift(s.c, ic0 - 1), book);
          if (msg) { hit = { msg, t: tsec + XMC[a] * NSPM / MSK_RATE, f: s.fest }; break outer; }
        }
      }
    }
    if (!hit) { // no decode: follow the noise (slow to rise, quick to fall)
      if (this.pnoise < 0) this.pnoise = pavg;
      else if (pavg > this.pnoise) this.pnoise = 0.9 * this.pnoise + 0.1 * pavg;
      else this.pnoise = pavg;
      return null;
    }
    let snr = 0;
    if (this.pnoise > 0) { const r = pmax / this.pnoise - 1; snr = r > 0 ? 10 * Math.log10(r) : -8; }
    let nsnr = Math.round(snr);
    nsnr = Math.max(-8, Math.min(24, nsnr));
    if (hit.msg === this.last && nsnr <= this.lastSnr && tsec >= this.tsec0) return null; // a repeat of the same ping
    this.last = hit.msg; this.lastSnr = nsnr;
    return { msg: hit.msg, snr: nsnr, t: hit.t, freq: Math.round(hit.f) };
  }
}

/** Decode a whole recording (12 kHz), block by block as WSJT-X does: every message heard, with its time. */
export function decodeMsk144(samples: ArrayLike<number>, opts?: Msk144Decoder['opts']): MskDecode[] {
  return decodeMsk144Part(new Msk144Decoder(opts), samples, 0);
}

/** Decode part of a T/R period (12 kHz samples starting `t0` seconds into it) with a decoder kept for the period. */
export function decodeMsk144Part(dec: Msk144Decoder, samples: ArrayLike<number>, t0: number): MskDecode[] {
  const out: MskDecode[] = [];
  const blk = new Float64Array(MSK_BLOCK);
  for (let p = 0; p + MSK_BLOCK <= samples.length; p += MSK_STEP) {
    for (let i = 0; i < MSK_BLOCK; i++) blk[i] = samples[p + i];
    const r = dec.decodeBlock(blk, t0 + (p + 1) / MSK_RATE);
    if (r) out.push(r);
  }
  return out;
}
