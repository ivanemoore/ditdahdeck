// WSPR receiver, ported from WSJT-X's wsprd (K1JT, K9AN, G4KLA; Fano decoder by KA9Q), GPL-3.0.
// Input: about 114 s of audio starting at an even minute. Steps: mix 1500 Hz to 0 Hz and decimate to 375 Hz,
// find candidate signals in the averaged spectrum, search time/frequency/drift against the sync vector,
// take soft symbols, de-interleave, Fano-decode the K=32 r=1/2 convolutional code and unpack Type 1, 2 and 3 messages.
import { WSPR_SYNC, wsprHash } from './wspr';

const PR3 = [...WSPR_SYNC].map(Number);
const METRIC = [0.9999,0.9998,0.9998,0.9998,0.9998,0.9998,0.9997,0.9997,0.9997,0.9997,0.9997,0.9996,0.9996,0.9996,0.9995,0.9995,0.9994,0.9994,0.9994,0.9993,0.9993,0.9992,0.9991,0.9991,0.999,0.9989,0.9988,0.9988,0.9988,0.9986,0.9985,0.9984,0.9983,0.9982,0.998,0.9979,0.9977,0.9976,0.9974,0.9971,0.9969,0.9968,0.9965,0.9962,0.996,0.9957,0.9953,0.995,0.9947,0.9941,0.9937,0.9933,0.9928,0.9922,0.9917,0.9911,0.9904,0.9897,0.989,0.9882,0.9874,0.9863,0.9855,0.9843,0.9832,0.9819,0.9806,0.9792,0.9777,0.976,0.9743,0.9724,0.9704,0.9683,0.9659,0.9634,0.9609,0.9581,0.955,0.9516,0.9481,0.9446,0.9406,0.9363,0.9317,0.927,0.9218,0.916,0.9103,0.9038,0.8972,0.8898,0.8822,0.8739,0.8647,0.8554,0.8457,0.8357,0.8231,0.8115,0.7984,0.7854,0.7704,0.7556,0.7391,0.721,0.7038,0.684,0.6633,0.6408,0.6174,0.5939,0.5678,0.541,0.5137,0.4836,0.4524,0.4193,0.385,0.3482,0.3132,0.2733,0.2315,0.1891,0.1435,0.098,0.0493,0,-0.051,-0.1052,-0.1593,-0.2177,-0.2759,-0.3374,-0.4005,-0.4599,-0.5266,-0.5935,-0.6626,-0.7328,-0.8051,-0.8757,-0.9498,-1.0271,-1.1019,-1.1816,-1.2642,-1.3459,-1.4295,-1.5077,-1.5958,-1.6818,-1.7647,-1.8548,-1.9387,-2.0295,-2.1152,-2.2154,-2.3011,-2.3904,-2.482,-2.5786,-2.673,-2.7652,-2.8616,-2.9546,-3.0526,-3.1445,-3.2445,-3.3416,-3.4357,-3.5325,-3.6324,-3.7313,-3.8225,-3.9209,-4.0248,-4.1278,-4.2261,-4.3193,-4.422,-4.5262,-4.6214,-4.7242,-4.8234,-4.9245,-5.0298,-5.125,-5.2232,-5.3267,-5.4332,-5.5342,-5.6431,-5.727,-5.8401,-5.935,-6.0407,-6.1418,-6.2363,-6.3384,-6.4536,-6.5429,-6.6582,-6.7433,-6.8438,-6.9478,-7.0789,-7.1894,-7.2714,-7.3815,-7.481,-7.5575,-7.6852,-7.8071,-7.858,-7.9724,-8.1,-8.2207,-8.2867,-8.4017,-8.5287,-8.6347,-8.7082,-8.8319,-8.9448,-9.0355,-9.1885,-9.2095,-9.2863,-9.4186,-9.5064,-9.6386,-9.7207,-9.8286,-9.9453,-10.0701,-10.1735,-10.3001,-10.2858,-10.5427,-10.5982,-10.7361,-10.7042,-10.9212,-11.0097,-11.0469,-11.1155,-11.2812,-11.3472,-11.4988,-11.5327,-11.6692,-11.9376,-11.8606,-12.1372,-13.2539];
const BIAS = 0.45;
const METTAB: [Int32Array, Int32Array] = [new Int32Array(256), new Int32Array(256)];
for (let i = 0; i < 256; i++) { METTAB[0][i] = Math.round(10 * (METRIC[i] - BIAS)); METTAB[1][i] = Math.round(10 * (METRIC[255 - i] - BIAS)); }
const POLY1 = 0xf2d05351, POLY2 = 0xe4613c47;
const parity = (v: number) => { v ^= v >>> 16; v ^= v >>> 8; v ^= v >>> 4; v ^= v >>> 2; v ^= v >>> 1; return v & 1; };
const encSym = (st: number) => (parity((st & POLY1) >>> 0) << 1) | parity((st & POLY2) >>> 0);

/** One decode. `type` 2 has no grid; `type` 3 has a 6-character grid and the call only if it was heard before
 *  (in a Type 1 or 2 message); otherwise `call` is empty (WSJT-X shows <...>). */
export interface WsprSpot { call: string; grid: string; dbm: number; snr: number; dt: number; freqHz: number; drift: number; type?: 1 | 2 | 3 }

/** Real audio (any rate) → complex baseband at 375 Hz, centred on 1500 Hz audio. */
export function toBaseband(x: Float32Array, rate: number): { i: Float32Array; q: Float32Array } {
  // 1) to 12 kHz: average into bins (simple anti-alias) with linear interpolation
  const r12 = 12000, ratio = rate / r12;
  const n12 = Math.floor(x.length / ratio);
  const y = new Float32Array(n12);
  const half = Math.max(1, Math.round(ratio / 2));
  for (let k = 0; k < n12; k++) {
    const c = Math.round(k * ratio);
    let s = 0, n = 0;
    for (let j = c - half + 1; j <= c + half - 1 && j < x.length; j++) if (j >= 0) { s += x[j]; n++; }
    y[k] = n ? s / n : 0;
  }
  // 2) mix 1500 Hz down and low-pass/decimate by 32 with a windowed-sinc FIR (cut-off ~170 Hz)
  const D = 32, TAPS = 641;
  const h = new Float32Array(TAPS);
  const fc = 170 / r12;
  for (let t = 0; t < TAPS; t++) {
    const m = t - (TAPS - 1) / 2;
    const sinc = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m);
    h[t] = sinc * (0.42 - 0.5 * Math.cos((2 * Math.PI * t) / (TAPS - 1)) + 0.08 * Math.cos((4 * Math.PI * t) / (TAPS - 1)));
  }
  const yi = new Float32Array(n12), yq = new Float32Array(n12);
  const w = (2 * Math.PI * 1500) / r12;
  for (let k = 0; k < n12; k++) { yi[k] = y[k] * Math.cos(w * k); yq[k] = -y[k] * Math.sin(w * k); }
  const nOut = Math.floor(n12 / D);
  const oi = new Float32Array(nOut), oq = new Float32Array(nOut);
  for (let m = 0; m < nOut; m++) {
    const c = m * D;
    let si = 0, sq = 0;
    for (let t = 0; t < TAPS; t++) { const j = c + t - (TAPS - 1) / 2; if (j >= 0 && j < n12) { si += yi[j] * h[t]; sq += yq[j] * h[t]; } }
    oi[m] = si; oq[m] = sq;
  }
  return { i: oi, q: oq };
}

function fft(re: Float64Array, im: Float64Array) {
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
        const p = i + k, q = p + len / 2;
        const vr = re[q] * cr - im[q] * ci, vi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - vr; im[q] = im[p] - vi; re[p] += vr; im[p] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const DT = 1 / 375, DF = 375 / 256;

/** Sync search / soft symbols (wsprd's sync_and_demodulate). */
function syncDemod(id: Float32Array, qd: Float32Array, f1: number, ifmin: number, ifmax: number, fstep: number,
  shift: number, lagmin: number, lagmax: number, lagstep: number, drift: number, mode: 0 | 1 | 2, out?: Uint8Array) {
  const np = id.length;
  let syncmax = -1e30, bestShift = shift, fbest = f1;
  if (mode === 0) { ifmin = 0; ifmax = 0; fstep = 0; }
  if (mode === 1) { lagmin = shift; lagmax = shift; }
  if (mode === 2) { lagmin = shift; lagmax = shift; ifmin = 0; ifmax = 0; }
  if (lagstep <= 0) lagstep = 1;
  if (fstep <= 0) { ifmin = 0; ifmax = 0; }
  const fsymb = new Float64Array(162);
  const c = [new Float64Array(256), new Float64Array(256), new Float64Array(256), new Float64Array(256)];
  const s = [new Float64Array(256), new Float64Array(256), new Float64Array(256), new Float64Array(256)];
  for (let ifreq = ifmin; ifreq <= ifmax; ifreq++) {
    const f0 = f1 + ifreq * fstep;
    for (let lag = lagmin; lag <= lagmax; lag += lagstep) {
      let ss = 0, totp = 0, fplast = -1e9;
      for (let i = 0; i < 162; i++) {
        const fp = f0 + (drift / 2) * (i - 81) / 81;
        if (fp !== fplast) {
          for (let t = 0; t < 4; t++) {
            const dphi = 2 * Math.PI * DT * (fp + (t - 1.5) * DF), cd = Math.cos(dphi), sd = Math.sin(dphi);
            c[t][0] = 1; s[t][0] = 0;
            for (let j = 1; j < 256; j++) { c[t][j] = c[t][j - 1] * cd - s[t][j - 1] * sd; s[t][j] = c[t][j - 1] * sd + s[t][j - 1] * cd; }
          }
          fplast = fp;
        }
        const p = [0, 0, 0, 0];
        for (let t = 0; t < 4; t++) {
          let ii = 0, qq = 0;
          const ct = c[t], st = s[t];
          for (let j = 0; j < 256; j++) {
            const k = lag + i * 256 + j;
            if (k > 0 && k < np) { ii += id[k] * ct[j] + qd[k] * st[j]; qq += -id[k] * st[j] + qd[k] * ct[j]; }
          }
          p[t] = Math.sqrt(ii * ii + qq * qq);
        }
        totp += p[0] + p[1] + p[2] + p[3];
        const cmet = (p[1] + p[3]) - (p[0] + p[2]);
        ss += PR3[i] === 1 ? cmet : -cmet;
        if (mode === 2) fsymb[i] = PR3[i] === 1 ? p[3] - p[1] : p[2] - p[0];
      }
      ss /= totp || 1;
      if (ss > syncmax) { syncmax = ss; bestShift = lag; fbest = f0; }
    }
  }
  if (mode === 2 && out) {
    let fs = 0, f2 = 0;
    for (let i = 0; i < 162; i++) { fs += fsymb[i] / 162; f2 += (fsymb[i] * fsymb[i]) / 162; }
    const fac = Math.sqrt(Math.max(1e-12, f2 - fs * fs));
    for (let i = 0; i < 162; i++) out[i] = Math.max(0, Math.min(255, Math.round(Math.max(-128, Math.min(127, (50 * fsymb[i]) / fac)) + 128)));
  }
  return { sync: syncmax, shift: bestShift, f: fbest };
}

function deinterleave(sym: Uint8Array) {
  const tmp = new Uint8Array(162);
  let p = 0;
  for (let i = 0; p < 162; i++) {
    let j = 0;
    for (let k = 0; k < 8; k++) if (i & (1 << k)) j |= 1 << (7 - k);
    if (j < 162) tmp[p++] = sym[j];
  }
  sym.set(tmp);
}

/** KA9Q's Fano sequential decoder for the K=32 r=1/2 code. Returns 81 bits as bytes, or null on timeout. */
function fano(symbols: Uint8Array, nbits = 81, delta = 60, maxcycles = 10000): Uint8Array | null {
  const metrics = new Int32Array(nbits * 4);
  for (let n = 0; n < nbits; n++) {
    const a = symbols[2 * n], b = symbols[2 * n + 1];
    metrics[n * 4] = METTAB[0][a] + METTAB[0][b]; metrics[n * 4 + 1] = METTAB[0][a] + METTAB[1][b];
    metrics[n * 4 + 2] = METTAB[1][a] + METTAB[0][b]; metrics[n * 4 + 3] = METTAB[1][a] + METTAB[1][b];
  }
  const enc = new Uint32Array(nbits + 1), gamma = new Int32Array(nbits + 1), tm0 = new Int32Array(nbits), tm1 = new Int32Array(nbits), bi = new Uint8Array(nbits);
  const tail = nbits - 31;
  let np = 0, t = 0;
  let lsym = encSym(0);
  let m0 = metrics[lsym], m1 = metrics[3 ^ lsym];
  if (m0 > m1) { tm0[0] = m0; tm1[0] = m1; } else { tm0[0] = m1; tm1[0] = m0; enc[0] = 1; }
  bi[0] = 0; gamma[0] = 0;
  const limit = maxcycles * nbits;
  let i = 1;
  for (; i <= limit; i++) {
    const ngamma = gamma[np] + (bi[np] ? tm1[np] : tm0[np]);
    if (ngamma >= t) {
      if (gamma[np] < t + delta) while (ngamma >= t + delta) t += delta;
      gamma[np + 1] = ngamma;
      enc[np + 1] = (enc[np] << 1) >>> 0;
      if (++np === nbits) break;
      lsym = encSym(enc[np]);
      if (np >= tail) { tm0[np] = metrics[np * 4 + lsym]; }
      else {
        m0 = metrics[np * 4 + lsym]; m1 = metrics[np * 4 + (3 ^ lsym)];
        if (m0 > m1) { tm0[np] = m0; tm1[np] = m1; } else { tm0[np] = m1; tm1[np] = m0; enc[np] = (enc[np] + 1) >>> 0; }
      }
      bi[np] = 0;
      continue;
    }
    for (;;) {
      if (np === 0 || gamma[np - 1] < t) {
        t -= delta;
        if (bi[np] !== 0) { bi[np] = 0; enc[np] = (enc[np] ^ 1) >>> 0; }
        break;
      }
      if (--np < tail && bi[np] !== 1) { bi[np]++; enc[np] = (enc[np] ^ 1) >>> 0; break; }
    }
  }
  if (i > limit) return null;
  const out = new Uint8Array(nbits >> 3);
  for (let k = 0; k < out.length; k++) out[k] = enc[7 + 8 * k] & 0xff;
  return out;
}

/** Calls heard in Type 1 and Type 2 messages, by their 15-bit hash, so Type 3 messages (hash + 6-character grid)
 *  can be shown with the call. Kept for the session (WSJT-X keeps its own the same way). */
export const wsprHashes = new Map<number, string>();
export function rememberWsprCall(call: string) { wsprHashes.set(wsprHash(call), call); }

const C37 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ ';
function unpackPfx(n3: number, base: string): string | null {
  if (n3 < 60000) {
    let n = n3; const p: string[] = [];
    for (let i = 2; i >= 0; i--) { p[i] = C37[n % 37]; n = Math.floor(n / 37); }
    const pfx = p.join('').trim();
    if (!pfx || pfx.includes(' ')) return null;
    return `${pfx}/${base}`;
  }
  const nc = n3 - 60000;
  if (nc <= 35) return `${base}/${C37[nc]}`;
  if (nc >= 36 && nc <= 125) return `${base}/${String(nc - 26).padStart(2, '0')}`;
  return null;
}

export interface WsprMsg { call: string; grid: string; dbm: number; type: 1 | 2 | 3 }
export function unpack(d: Uint8Array): WsprMsg | null {
  const n1 = (d[0] << 20) + (d[1] << 12) + (d[2] << 4) + ((d[3] >> 4) & 15);
  const n2 = ((d[3] & 15) << 18) + (d[4] << 10) + (d[5] << 2) + ((d[6] >> 6) & 3);
  if (n1 >= 262177560) return null;
  let n = n1;
  const t: string[] = [];
  t[5] = C37[(n % 27) + 10]; n = Math.floor(n / 27);
  t[4] = C37[(n % 27) + 10]; n = Math.floor(n / 27);
  t[3] = C37[(n % 27) + 10]; n = Math.floor(n / 27);
  t[2] = C37[n % 10]; n = Math.floor(n / 10);
  t[1] = C37[n % 36]; n = Math.floor(n / 36);
  if (n > 36) return null;
  t[0] = C37[n];
  const call = t.join('').trim();
  const ntype = (n2 & 127) - 64;
  const plainCall = /^[A-Z0-9]{1,2}[0-9][A-Z]{1,3}$/;
  if (ntype >= 0 && ntype <= 62) {
    const nu = ntype % 10;
    if (!plainCall.test(call)) return null;
    if (nu === 0 || nu === 3 || nu === 7) {
      // Type 1: plain call, 4-character grid, standard power
      const ng = n2 >> 7;
      if (ng >= 32400 || ntype > 60) return null;
      const a = Math.floor(ng / 180), b = ng % 180;
      const x = 179 - a;
      const grid = String.fromCharCode(65 + Math.floor(x / 10)) + String.fromCharCode(65 + Math.floor(b / 10)) + String(x % 10) + String(b % 10);
      if (!/^[A-R]{2}[0-9]{2}$/.test(grid)) return null;
      return { call, grid, dbm: ntype, type: 1 };
    }
    // Type 2: a prefix or suffix on the call, and power (no grid)
    const nadd = nu > 7 ? nu - 7 : nu > 3 ? nu - 3 : nu;
    const full = unpackPfx((n2 >> 7) + 32768 * (nadd - 1), call);
    const dbm = ntype - nadd;
    if (!full || dbm < 0 || dbm > 60 || ![0, 3, 7].includes(dbm % 10)) return null;
    return { call: full, grid: '', dbm, type: 2 };
  }
  if (ntype < 0) {
    // Type 3: 6-character grid (sent in the call field, first letter last), callsign hash, power
    const dbm = -(ntype + 1);
    if (call.length !== 6) return null;
    const grid = call[5] + call.slice(0, 5);
    if (!/^[A-R]{2}[0-9]{2}[A-X]{2}$/.test(grid) || dbm > 60 || ![0, 3, 7].includes(dbm % 10)) return null;
    const ihash = (n2 - ntype - 64) / 128;
    return { call: wsprHashes.get(ihash) ?? '', grid, dbm, type: 3 };
  }
  return null;
}

/** Decode one 2-minute WSPR cycle from complex baseband (375 Hz). */
export function decodeWspr(id: Float32Array, qd: Float32Array, dialHz = 0): WsprSpot[] {
  const npoints = id.length;
  const nffts = 4 * Math.floor(npoints / 512) - 1;
  if (nffts < 300) return [];
  const w = new Float64Array(512).map((_, k) => Math.sin(0.006147931 * k));
  const ps: Float32Array[] = Array.from({ length: 512 }, () => new Float32Array(nffts));
  const re = new Float64Array(512), im = new Float64Array(512);
  for (let i = 0; i < nffts; i++) {
    for (let j = 0; j < 512; j++) { const k = i * 128 + j; re[j] = (k < npoints ? id[k] : 0) * w[j]; im[j] = (k < npoints ? qd[k] : 0) * w[j]; }
    fft(re, im);
    for (let j = 0; j < 512; j++) { let k = j + 256; if (k > 511) k -= 512; ps[j][i] = re[k] * re[k] + im[k] * im[k]; }
  }
  const psavg = new Float64Array(512);
  for (let j = 0; j < 512; j++) for (let i = 0; i < nffts; i++) psavg[j] += ps[j][i];
  const smspec = new Float64Array(411);
  for (let i = 0; i < 411; i++) for (let j = -3; j <= 3; j++) smspec[i] += psavg[256 - 205 + i + j];
  const sorted = Array.from(smspec).sort((a, b) => a - b);
  const noise = sorted[122] || 1e-12;
  const minSnr = 10 ** (-8 / 10);
  for (let j = 0; j < 411; j++) { smspec[j] = smspec[j] / noise - 1; if (smspec[j] < minSnr) smspec[j] = 0.1 * minSnr; }
  interface Cand { freq: number; snr: number; drift: number; shift: number; sync: number }
  let cands: Cand[] = [];
  for (let j = 1; j < 410 && cands.length < 200; j++) {
    if (smspec[j] > smspec[j - 1] && smspec[j] > smspec[j + 1]) cands.push({ freq: (j - 205) * (DF / 2), snr: 10 * Math.log10(smspec[j]) - 28.3, drift: 0, shift: 0, sync: 0 });
  }
  cands = cands.filter((c) => c.freq >= -110 && c.freq <= 110).sort((a, b) => b.snr - a.snr).slice(0, 30);
  // coarse search on the spectrogram (bins are DF/2 = 0.73 Hz apart; tones are 2 bins apart)
  const df2 = DF / 2;
  for (const c of cands) {
    let smax = -1e30;
    const if0 = Math.round(c.freq / df2) + 256;
    for (let ifr = if0 - 2; ifr <= if0 + 2; ifr++) {
      for (let k0 = -10; k0 < 22; k0++) {
        for (let idrift = -4; idrift <= 4; idrift++) {
          let ss = 0, pw = 0;
          for (let k = 0; k < 162; k++) {
            const ifd = Math.trunc(ifr + ((k - 81) / 81) * idrift / (2 * df2));
            const kindex = k0 + 2 * k;
            if (kindex < 0 || kindex >= nffts || ifd < 3 || ifd > 508) continue;
            const p0 = Math.sqrt(ps[ifd - 3][kindex]), p1 = Math.sqrt(ps[ifd - 1][kindex]), p2 = Math.sqrt(ps[ifd + 1][kindex]), p3 = Math.sqrt(ps[ifd + 3][kindex]);
            ss += (2 * PR3[k] - 1) * ((p1 + p3) - (p0 + p2));
            pw += p0 + p1 + p2 + p3;
          }
          const sync = ss / (pw || 1);
          if (sync > smax) { smax = sync; c.shift = 128 * (k0 + 1); c.drift = idrift; c.freq = (ifr - 256) * df2; c.sync = sync; }
        }
      }
    }
  }
  const spots: WsprSpot[] = [];
  const sym = new Uint8Array(162);
  for (const c of cands) {
    if (c.sync < 0.1) continue;
    let r = syncDemod(id, qd, c.freq, 0, 0, 0, c.shift, c.shift - 128, c.shift + 128, 64, c.drift, 0);
    r = syncDemod(id, qd, r.f, -2, 2, 0.25, r.shift, 0, 0, 0, c.drift, 1);
    let drift = c.drift, sync = r.sync;
    for (const dd of [0.5, -0.5]) {
      const t = syncDemod(id, qd, r.f, 0, 0, 0, r.shift, 0, 0, 0, c.drift + dd, 1);
      if (t.sync > sync) { sync = t.sync; drift = c.drift + dd; }
    }
    if (sync < 0.1) continue;
    let f = r.f, shift = r.shift;
    const a = syncDemod(id, qd, f, 0, 0, 0, shift, shift - 32, shift + 32, 16, drift, 0); shift = a.shift;
    const b = syncDemod(id, qd, f, -2, 2, 0.05, shift, 0, 0, 0, drift, 1); f = b.f;
    if (b.sync < 0.12) continue;
    if (spots.some((s) => Math.abs(s.freqHz - (dialHz + 1500 + f)) < 4)) continue;
    let got: ReturnType<typeof unpack> = null;
    for (let idt = 0; idt <= 8 && !got; idt++) { // jitter the timing a little around the best lag
      const ii = ((idt + 1) >> 1) * (idt % 2 ? -1 : 1) * 8;
      syncDemod(id, qd, f, 0, 0, 0, shift + ii, 0, 0, 0, drift, 2, sym);
      let sq = 0; for (let i = 0; i < 162; i++) { const y = sym[i] - 128; sq += y * y; }
      if (Math.sqrt(sq / 162) <= 52 * (50 / 64)) continue;
      const s2 = sym.slice(); deinterleave(s2);
      const dec = fano(s2, 81, 60, idt === 0 ? 10000 : 3000);
      if (dec) got = unpack(dec);
    }
    if (got && got.type !== 3) rememberWsprCall(got.call);
    if (got && !spots.some((s) => s.call === got!.call && s.type === got!.type && (s.call || s.grid === got!.grid))) {
      spots.push({ ...got, snr: Math.round(c.snr), dt: Math.round((shift * DT - 1) * 10) / 10, freqHz: Math.round(dialHz + 1500 + f), drift: Math.round(drift) });
    }
  }
  return spots;
}
