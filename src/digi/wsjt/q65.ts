// Q65: WSJT-X's mode for weak and fading signals (6 m ionoscatter, EME, rain scatter, microwaves), by K1JT and
// IV3NWV. 85 symbols of 65-FSK (22 of them a sync tone) carrying FT8's 77-bit message in a (63,13) Q-ary RA code
// over GF(64). Periods of 15, 30, 60, 120 or 300 s, and tone spacings A–E (1, 2, 4, 8, 16 × the baud rate).
//
// The codec (encoder, fast-fading intrinsics, belief-propagation decoder) is WSJT-X's own C code compiled to
// WebAssembly (native/q65, q65wasm.ts). The rest is a TypeScript port of WSJT-X's lib/qra/q65/q65.f90 (q65_dec0,
// q65_symspec, q65_ccf_22, q65_s1_to_s3, q65_bzap, q65_dec_q012, q65_snr), q65_ap.f90, ft8apset.f90 and genq65.f90
// (GPL-3.0, Copyright (C) Joe Taylor K1JT, Nico Palermo IV3NWV and the WSJT Development Group). Not ported: averaging
// over several periods, "q3" list decoding of expected messages, and the deeper time/frequency search (q65_loops).
// Checked against WSJT-X's own decoder on q65sim's output (tests/q65.ts).
import { fftComplex, fftReal } from './fft';
import { pack77 } from './pack_jt77';
import { unpack77 } from './unpack_jt77';
import type { HashCallBook } from './hashcall';
import { Q65_WASM } from './q65wasm';

export const Q65_RATE = 12000;
const NSTEP = 8;
const ISYNC = [1, 9, 12, 13, 15, 22, 23, 26, 27, 33, 35, 38, 46, 50, 55, 60, 62, 66, 69, 74, 76, 85];
export const Q65_NSPS: Record<number, number> = { 15: 1800, 30: 3600, 60: 7200, 120: 16000, 300: 41472 };
export type Q65Period = 15 | 30 | 60 | 120 | 300;
/** "30A" → period 30, submode 0. */
export function parseQ65(name: string): { period: Q65Period; sub: number } | null {
  const m = /^(15|30|60|120|300)([A-E])$/i.exec(name.trim());
  return m ? { period: Number(m[1]) as Q65Period, sub: m[2].toUpperCase().charCodeAt(0) - 65 } : null;
}

// ---------------- the codec (WebAssembly) ----------------
interface Codec { enc(x: Int32Array): Int32Array; decode(s3: Float32Array, LL: number, sub: number, b90ts: number, apmask: Int32Array, apsym: Int32Array, maxiters: number): { irc: number; dat4: Int32Array; esnodb: number } }
let codecP: Promise<Codec> | null = null;
export function q65Codec(): Promise<Codec> {
  return (codecP ??= (async () => {
    const bin = Uint8Array.from(atob(Q65_WASM), (c) => c.charCodeAt(0));
    const f32 = Math.fround;
    const env = { pow: Math.pow, powf: (a: number, b: number) => f32(Math.pow(a, b)), logf: (x: number) => f32(Math.log(x)), log10f: (x: number) => f32(Math.log10(x)), expf: (x: number) => f32(Math.exp(x)) };
    const { instance } = await WebAssembly.instantiate(bin.buffer as ArrayBuffer, { env });
    const ex = instance.exports as unknown as { memory: WebAssembly.Memory; malloc(n: number): number; q65_enc_(x: number, y: number): void; q65_intrinsics_ff_(s3: number, sub: number, b90: number, fm: number, prob: number): void; q65_dec_(s3: number, prob: number, apm: number, aps: number, it: number, esno: number, xdec: number, rc: number): void };
    const MAXLL = 64 * 18;
    const pS3 = ex.malloc(4 * MAXLL * 63), pProb = ex.malloc(4 * 64 * 63), pX = ex.malloc(4 * 13), pY = ex.malloc(4 * 63);
    const pApm = ex.malloc(4 * 13), pAps = ex.malloc(4 * 13), pI = ex.malloc(4 * 8), pF = ex.malloc(4 * 4);
    const i32 = () => new Int32Array(ex.memory.buffer), fl = () => new Float32Array(ex.memory.buffer);
    ex.q65_enc_(pX, pY); // initialise the codec
    return {
      enc(x) { i32().set(x, pX >> 2); ex.q65_enc_(pX, pY); return i32().slice(pY >> 2, (pY >> 2) + 63); },
      decode(s3, LL, sub, b90ts, apmask, apsym, maxiters) {
        fl().set(s3.subarray(0, LL * 63), pS3 >> 2);
        const I = i32(), F = fl();
        I[pI >> 2] = sub; I[(pI >> 2) + 1] = 1; I[(pI >> 2) + 2] = maxiters; F[pF >> 2] = b90ts;
        ex.q65_intrinsics_ff_(pS3, pI, pF, pI + 4, pProb);
        i32().set(apmask, pApm >> 2); i32().set(apsym, pAps >> 2);
        ex.q65_dec_(pS3, pProb, pApm, pAps, pI + 8, pF + 4, pX, pI + 12);
        const J = i32();
        return { irc: J[(pI >> 2) + 3], dat4: J.slice(pX >> 2, (pX >> 2) + 13), esnodb: fl()[(pF >> 2) + 1] };
      },
    };
  })());
}

// ---------------- messages ----------------
const bits77 = (msg: string): number[] | null => { try { const b = pack77(msg.trim().toUpperCase()); return b?.length === 77 ? b : null; } catch { return null; } };
/** 77 bits → the 13 six-bit payload symbols (78 bits, the last 0). */
function dat4Of(b: number[]): Int32Array {
  const d = new Int32Array(13);
  for (let i = 0; i < 12; i++) { let v = 0; for (let k = 0; k < 6; k++) v = (v << 1) | b[i * 6 + k]; d[i] = v; }
  let v = 0; for (let k = 0; k < 5; k++) v = (v << 1) | b[72 + k]; d[12] = 2 * v;
  return d;
}
function bitsOf(d: ArrayLike<number>): number[] {
  const b: number[] = [];
  for (let i = 0; i < 12; i++) for (let k = 5; k >= 0; k--) b.push((d[i] >> k) & 1);
  const last = d[12] >> 1; for (let k = 4; k >= 0; k--) b.push((last >> k) & 1);
  return b;
}
/** The 85 tones of a message (0 = the sync tone), or null if it can't be packed. */
export async function q65Tones(msg: string): Promise<number[] | null> {
  const b = bits77(msg);
  if (!b) return null;
  // RR73 is sent as the grid "RR73" in WSJT-X's Q65 (genq65.f90)
  let ng = 0; for (let k = 59; k < 74; k++) ng = (ng << 1) | b[k];
  if (ng === 32373) '111111010010011'.split('').forEach((c, i) => { b[59 + i] = Number(c); });
  const cw = (await q65Codec()).enc(dat4Of(b));
  const t: number[] = [];
  let j = 0, k = 0;
  for (let i = 1; i <= 85; i++) { if (i === ISYNC[j]) { j++; t.push(0); } else t.push(cw[k++] + 1); }
  return t;
}
/** The transmit audio at `rate`, the sync tone at `audioHz`, starting at the period's start (silence in front). */
export async function q65Wave(msg: string, period: Q65Period, sub: number, rate = Q65_RATE, audioHz = 1000): Promise<Float32Array | null> {
  const tones = await q65Tones(msg);
  if (!tones) return null;
  const nsps = Q65_NSPS[period] * rate / Q65_RATE, baud = rate / nsps, mode = 1 << sub;
  const out = new Float32Array(85 * nsps);
  let phi = 0, k = 0;
  for (const t of tones) { const d = 2 * Math.PI * (audioHz + t * baud * mode) / rate; for (let j = 0; j < nsps; j++) { out[k++] = Math.sin(phi); phi += d; if (phi > 2 * Math.PI) phi -= 2 * Math.PI; } }
  return out;
}
/** When a transmission starts within the period (WSJT-X: 0.5 s, or 1 s from 60-s periods up). */
export const q65StartS = (period: Q65Period) => (Q65_NSPS[period] >= 7200 ? 1.0 : 0.5);

// ---------------- AP (a-priori) information: ft8apset + q65_ap ----------------
const MCQ = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0];
/** apsym0: the 58 bits of "MYCALL HISCALL" (99 where unknown). */
function apsymOf(mycall: string, hiscall: string): number[] {
  const ap = new Array(58).fill(0); ap[0] = 99; ap[29] = 99;
  if (mycall.trim().length < 3) return ap;
  const noHis = hiscall.trim().length < 3;
  const msg = `${mycall.trim()} ${noHis ? 'KA1ABC' : hiscall.trim()} RRR`;
  const b = bits77(msg);
  if (!b) return ap;
  const i3 = (b[74] << 2) | (b[75] << 1) | b[76];
  if (i3 !== 1) return ap;
  const u = unpack77(b);
  if (!u.success || u.msg.trim() !== msg.toUpperCase()) return ap;
  const out = b.slice(0, 58);
  if (noHis) out[29] = 99;
  return out;
}
/** The AP mask and symbols (13 six-bit values each) for pass `ipass`: 1 = "CQ ? ?", 2 = "MyCall ? ?". */
function apFor(ipass: number, apsym0: number[]): { mask: Int32Array; sym: Int32Array; type: number } | null {
  const type = [0, 1, 2][ipass] ?? 0;
  const m = new Array(78).fill(0), s = new Array(78).fill(0);
  if (type === 1) { for (let i = 0; i < 29; i++) { m[i] = 1; s[i] = MCQ[i]; } }
  else if (type === 2) { if (apsym0[0] > 1) return null; for (let i = 0; i < 29; i++) { m[i] = 1; s[i] = apsym0[i]; } }
  else return null;
  for (let i = 74; i < 78; i++) m[i] = 1;
  s[74] = 0; s[75] = 0; s[76] = 1; s[77] = 0;
  const pack = (a: number[]) => { const o = new Int32Array(13); for (let i = 0; i < 13; i++) { let v = 0; for (let k = 0; k < 6; k++) v = (v << 1) | a[i * 6 + k]; o[i] = v; } return o; };
  return { mask: pack(m), sym: pack(s), type };
}

// ---------------- receive ----------------
export interface Q65Decode { msg: string; snr: number; dt: number; freq: number; ap: number }
export interface Q65Opts { period: Q65Period; sub: number; rxHz: number; tol: number; depth?: 1 | 2 | 3; mycall?: string; hiscall?: string; fa?: number; fb?: number; book?: HashCallBook }

const smo121 = (x: Float32Array, n: number) => { let x0 = x[0]; for (let i = 1; i < n - 1; i++) { const x1 = x[i]; x[i] = 0.5 * x[i] + 0.25 * (x0 + x[i + 1]); x0 = x1; } };

/** Decode one period of audio (12 kHz, 16-bit scale, starting at the period's start). */
export async function decodeQ65(iwave: ArrayLike<number>, o: Q65Opts): Promise<Q65Decode[]> {
  const codec = await q65Codec();
  const nsps = Q65_NSPS[o.period], mode = 1 << o.sub, LL = 64 * (2 + mode);
  const df = Q65_RATE / nsps, istep = nsps / NSTEP, baud = Q65_RATE / nsps;
  const iz = Math.trunc(5000 / df);
  const txt = 85 * nsps / Q65_RATE;
  const jz = Math.trunc((txt + (nsps >= 6912 ? 2 : 1)) * Q65_RATE / istep);
  const npts = o.period * Q65_RATE;
  let nsmo = Math.trunc(0.5 * mode * mode); if (nsmo < 1) nsmo = 1; if (nsmo <= 1) nsmo = 0;
  const dtstep = nsps / (NSTEP * Q65_RATE);
  const lag1 = Math.trunc(-1 / dtstep), lag2 = Math.trunc(1 / dtstep + 0.9999);
  const j0 = Math.trunc((nsps >= 7200 ? 1.0 : 0.5) / dtstep);
  const depth = o.depth ?? 3;
  let ibwa = mode === 1 ? 1 : mode === 2 ? 3 : 8, ibwb = Math.min(15, ibwa + 6), maxiters = 40;
  if (depth === 2) maxiters = 60;
  if (depth === 3) { ibwa = Math.max(1, ibwa - 2); ibwb = Math.min(15, ibwb + 2); maxiters = 100; }
  const sync = new Float32Array(86).fill(-22 / 63); for (const k of ISYNC) sync[k] = 1;

  // q65_symspec: s1[i][j] (i = 1..iz frequency bin, j = 1..jz time step), power spectra NSTEP times a symbol
  const s1 = Array.from({ length: jz + 1 }, () => new Float32Array(iz + 1)); // s1[j][i]
  const x = new Float64Array(nsps), re = new Float64Array(nsps), im = new Float64Array(nsps);
  const fac = 1 / 32767;
  for (let j = 1; j <= jz; j += 2) {
    const i1 = (j - 1) * istep;
    for (let i = 0; i < nsps; i++) x[i] = fac * ((iwave[i1 + i] as number) ?? 0);
    fftReal(x, re, im);
    const row = s1[j];
    for (let i = 1; i <= iz; i++) row[i] = re[i] * re[i] + im[i] * im[i];
    const sub1 = row.subarray(1);
    for (let k = 0; k < nsmo; k++) smo121(sub1, iz);
    if (j >= 3) { const a = s1[j - 2], b = s1[j - 1]; for (let i = 1; i <= iz; i++) b[i] = 0.5 * (a[i] + row[i]); }
  }

  const apsym0 = apsymOf(o.mycall ?? '', o.hiscall ?? '').map((v) => (v === -1 ? 0 : v));
  const npasses = 2;

  /** q65_s1_to_s3 (+ q65_bzap) for a signal at bin i0+ipk and lag jpk, then q65_dec_q012. */
  const tryAt = (i0: number, ipk: number, jpk: number): { dat4: Int32Array; esnodb: number; ap: number } | null => {
    const s3 = new Float32Array(LL * 63);
    const i1 = i0 + ipk - 64 + mode, i2 = i1 + LL - 1;
    if (i1 >= 1 && i2 <= iz) {
      let j = j0 + jpk - 7, n = 0;
      for (let k = 1; k <= 85; k++) {
        j += 8;
        if (sync[k] > 0) continue;
        n++;
        if (j >= 1 && j <= jz) for (let i = 0; i < LL; i++) s3[(n - 1) * LL + i] = s1[j][i1 + i];
      }
    }
    // q65_bzap: a bin that's the loudest in more than 15 symbols is a birdie
    const hist = new Int32Array(LL);
    for (let n = 0; n < 63; n++) { let k = 0, best = -Infinity; for (let i = 0; i < LL; i++) if (s3[n * LL + i] > best) { best = s3[n * LL + i]; k = i; } hist[k]++; }
    for (let i = 0; i < LL; i++) if (hist[i] > 15) for (let n = 0; n < 63; n++) s3[n * LL + i] = 1;
    for (let ipass = 0; ipass <= npasses; ipass++) {
      let mask: Int32Array = new Int32Array(13), sym: Int32Array = new Int32Array(13), type = 0;
      if (ipass >= 1) { const a = apFor(ipass, apsym0); if (!a) continue; mask = a.mask; sym = a.sym; type = a.type; }
      for (let ibw = ibwa; ibw <= ibwb; ibw++) {
        const b90ts = Math.pow(1.72, ibw) / baud;
        const r = codec.decode(s3, LL, o.sub, b90ts, mask, sym, maxiters);
        let irc = r.irc;
        if (r.dat4.reduce((a, b) => a + b, 0) <= 0) irc = -2;
        if (irc >= 0) return { dat4: r.dat4, esnodb: r.esnodb, ap: type };
      }
    }
    return null;
  };

  // q65_ccf_22: sync on the 22 sync symbols, for every frequency bin from fa to fb
  const ftol = o.tol, nfqso = o.rxHz;
  let ia = Math.trunc(Math.max(o.fa ?? 200, 100) / df), ib = Math.trunc(Math.min(o.fb ?? 4000, 4900) / df);
  if (ia >= ib) ia = ib - Math.trunc(ftol / df);
  const ccf2 = new Float32Array(iz + 1), xdt2 = new Float32Array(iz + 1);
  let ccfbest = 0, ibest = 0, lagbest = 0;
  for (let i = ia; i <= ib; i++) {
    let s1avg = 0; for (let j = 1; j <= jz; j++) s1avg += s1[j][i];
    let ccfmax = 0, lagpk = 0;
    for (let lag = lag1; lag <= lag2; lag++) {
      let ccft = 0;
      for (const k of ISYNC) { const j = NSTEP * (k - 1) + 1 + lag + j0; if (j >= 1 && j <= jz) ccft += s1[j][i]; }
      ccft -= (22 / jz) * s1avg;
      if (ccft > ccfmax) { ccfmax = ccft; lagpk = lag; }
    }
    ccf2[i] = ccfmax; xdt2[i] = lagpk * dtstep;
    if (ccfmax > ccfbest && Math.abs(i * df - nfqso) <= ftol) { ccfbest = ccfmax; ibest = i; lagbest = lagpk; }
  }
  for (let i = 0; i <= ia; i++) ccf2[i] = 0;
  for (let i = ib; i <= iz; i++) ccf2[i] = 0;
  const i0 = Math.round(nfqso / df);
  const out: Q65Decode[] = [];
  const done: number[] = [];
  const report = (r: { dat4: Int32Array; esnodb: number; ap: number }, dt: number, f0: number) => {
    const u = unpack77(bitsOf(r.dat4), o.book);
    if (!u.success) return;
    const msg = u.msg.trim();
    if (out.some((d) => d.msg === msg)) return;
    out.push({ msg, snr: Math.round(snrOf(r.dat4, dt, f0)), dt: Math.round(dt * 10) / 10, freq: Math.round(f0), ap: r.ap });
    done.push(f0);
  };
  // q65_snr: line up all 85 symbols of the decoded message
  const snrOf = (dat4: Int32Array, dtdec: number, f0dec: number) => {
    const cw = codec.enc(dat4);
    const tone: number[] = []; let si = 0, k2 = 0;
    for (let j = 1; j <= 85; j++) { if (j === ISYNC[si]) { si++; tone.push(0); } else tone.push(cw[k2++] + 1); }
    const spec = new Float64Array(iz + 1);
    const lagpk = Math.round(dtdec / dtstep);
    for (let k = 1; k <= 85; k++) {
      const j = j0 + NSTEP * (k - 1) + 1 + lagpk;
      if (j >= 1 && j <= jz) for (let i = 1; i <= iz; i++) { const ii = i + mode * tone[k - 1]; if (ii >= 1 && ii <= iz) spec[i] += s1[j][ii]; }
    }
    const c0 = Math.round(f0dec / df), nsum = Math.max(10 * mode, Math.round(50 / df));
    const a = Math.max(1, c0 - 2 * nsum), b = Math.min(iz, c0 + 2 * nsum);
    let s1s = 0, s2s = 0; for (let i = a; i < a + nsum; i++) s1s += spec[i]; for (let i = b - nsum + 1; i <= b; i++) s2s += spec[i];
    const avg = (s1s + s2s) / (2 * nsum) || 1;
    let area = 0; for (let i = a + nsum; i <= b - nsum; i++) area += spec[i] / avg - 1;
    return 10 * Math.log10(Math.max(1, area)) - 10 * Math.log10(2500 / df);
  };

  // ---- q65_loops: a finer search around a signal (DT and frequency steps, more spreads), on the analytic signal at
  // 6000 Sa/s (ana64), one AP pass at a time ----
  let c00: { re: Float64Array; im: Float64Array } | null = null;
  const ana64 = () => {
    if (c00) return c00;
    const n1 = npts, n2 = n1 / 2, f = 2 / (32767 * n1);
    const re1 = new Float64Array(n1), im1 = new Float64Array(n1);
    for (let i = 0; i < n1; i++) re1[i] = f * ((iwave[i] as number) ?? 0);
    fftComplex(re1, im1, false);
    for (let i = n2 / 2 + 1; i < n2; i++) { re1[i] = 0; im1[i] = 0; }
    re1[0] *= 0.5; im1[0] *= 0.5;
    const re2 = re1.slice(0, n2), im2 = im1.slice(0, n2);
    fftComplex(re2, im2, true);
    for (let i = 0; i < n2; i++) { re2[i] *= n2; im2[i] *= n2; } // FFTW's inverse isn't normalized
    return (c00 = { re: re2, im: im2 });
  };
  const loops = (xdt0: number, f0: number): { r: { dat4: Int32Array; esnodb: number; ap: number }; dt: number; f: number } | null => {
    const c = ana64(), npts2 = npts / 2, nsps2 = nsps / 2, baud2 = 6000 / nsps2;
    let jpk0 = Math.trunc((xdt0 + (o.period <= 30 ? 0.5 : 1.0)) * 6000); if (jpk0 < 0) jpk0 = 0;
    const idmax = depth === 3 ? 5 : depth === 2 ? 3 : 1, maxdist = depth >= 2 ? 5 : 4, ibw0 = Math.trunc((ibwa + ibwb) / 2);
    const c0r = new Float64Array(npts2), c0i = new Float64Array(npts2);
    const cr = new Float64Array(nsps2), ci = new Float64Array(nsps2);
    const s3 = new Float32Array(LL * 63);
    for (let ipass = 0; ipass <= npasses; ipass++) {
      let mask: Int32Array = new Int32Array(13), sym: Int32Array = new Int32Array(13), type = 0;
      if (ipass >= 1) { const a = apFor(ipass, apsym0); if (!a) continue; mask = a.mask; sym = a.sym; type = a.type; }
      for (let idf = 1; idf <= idmax; idf++) {
        let ndf = Math.trunc(idf / 2); if (idf % 2 === 0) ndf = -ndf;
        // twkfreq: shift by -(f0 + 0.5*baud*ndf), no drift
        const dphi = Math.fround(-(f0 + 0.5 * baud2 * ndf) * (6.283185307 / 6000)), wr0 = Math.cos(dphi), wi0 = Math.sin(dphi);
        let wr = 1, wi = 0;
        for (let i = 0; i < npts2; i++) { const t = wr * wr0 - wi * wi0; wi = wr * wi0 + wi * wr0; wr = t; c0r[i] = wr * c.re[i] - wi * c.im[i]; c0i[i] = wr * c.im[i] + wi * c.re[i]; }
        for (let idt = 1; idt <= idmax; idt++) {
          let ndt = Math.trunc(idt / 2); if (idt % 2 === 0) ndt = -ndt;
          let jpk = jpk0 + Math.trunc(nsps2 * ndt / 16); jpk = Math.min(29000, Math.max(0, jpk));
          // spec64: the 63 data symbols' spectra, equalized for the passband shape
          let jj = 0, ns = 0;
          for (let k = 1; k <= 84; k++) {
            if (k === ISYNC[ns]) { ns++; continue; }
            let ja = (k - 1) * nsps2 + jpk, jb = ja + nsps2 - 1;
            if (ja < 0) ja = 0; if (jb > npts2 - 1) jb = npts2 - 1;
            const nz = jb - ja;
            cr.fill(0); ci.fill(0);
            for (let t = 0; t <= nz && t < nsps2; t++) { cr[t] = c0r[ja + t]; ci[t] = c0i[ja + t]; }
            fftComplex(cr, ci, false);
            for (let ii = 1; ii <= LL; ii++) { let i = ii - 65 + mode; if (i < 0) i += nsps2; s3[jj * LL + ii - 1] = cr[i] * cr[i] + ci[i] * ci[i]; }
            jj++;
          }
          const xb0 = new Float64Array(LL);
          for (let i = 0; i < LL; i++) { const col: number[] = []; for (let n = 0; n < 63; n++) col.push(s3[n * LL + i]); col.sort((p, q) => p - q); xb0[i] = col[Math.min(62, Math.max(0, Math.round(63 * 0.45) - 1))]; }
          const nh = 25, xb = new Float64Array(LL);
          { let a = 0; for (let i = 0; i < nh - 1; i++) a += xb0[i]; for (let i = 0; i < nh - 1; i++) xb[i] = a / (nh - 1); }
          { let a = 0; for (let i = LL - nh; i < LL; i++) a += xb0[i]; for (let i = LL - nh; i < LL; i++) xb[i] = a / (nh - 1); }
          for (let i = nh; i <= LL - nh; i++) { let a = 0; for (let t = i - nh + 1; t <= i + nh; t++) a += xb0[t - 1]; xb[i - 1] = a / (2 * nh + 1); }
          for (let n = 0; n < 63; n++) for (let i = 0; i < LL; i++) s3[n * LL + i] /= xb[i] + 0.001;
          // normalise to the 40th percentile, clip at 20, zap birdies
          const all = Array.from(s3).sort((p, q) => p - q);
          const base = all[Math.min(all.length - 1, Math.max(0, Math.round(all.length * 0.4) - 1))] || 1;
          for (let i = 0; i < s3.length; i++) { s3[i] /= base; if (s3[i] > 20) s3[i] = 20; }
          const hist = new Int32Array(LL);
          for (let n = 0; n < 63; n++) { let kk = 0, best = -Infinity; for (let i = 0; i < LL; i++) if (s3[n * LL + i] > best) { best = s3[n * LL + i]; kk = i; } hist[kk]++; }
          for (let i = 0; i < LL; i++) if (hist[i] > 15) for (let n = 0; n < 63; n++) s3[n * LL + i] = 1;
          for (let ibw = ibwa; ibw <= ibwb; ibw++) {
            if (ndf * ndf + ndt * ndt + (ibw - ibw0) ** 2 > maxdist) continue;
            const b90 = Math.pow(1.72, ibw);
            if (b90 > 345) continue;
            const res = codec.decode(s3, LL, o.sub, b90 / baud2, mask, sym, maxiters);
            let irc = res.irc;
            if (res.dat4.reduce((a, b) => a + b, 0) <= 0) irc = -2;
            if (irc >= 0) return { r: { dat4: res.dat4, esnodb: res.esnodb, ap: type }, dt: xdt0 + nsps2 * ndt / (16 * 6000), f: f0 + 0.5 * baud2 * ndf };
          }
        }
      }
    }
    return null;
  };

  // At the receive frequency first (q65_dec0, then q65_loops there), then every other candidate in the band.
  {
    const f0a = nfqso + (ibest - i0) * df, xdta = lagbest * dtstep;
    const r = ibest > 0 ? tryAt(i0, ibest - i0, lagbest) : null;
    if (r) report(r, xdta, f0a);
    else if (ibest > 0) { const l = loops(xdta, f0a); if (l) report(l.r, l.dt, l.f); }
  }
  // Candidates (q65_ccf_22's list): peaks well above the median, in frequency order.
  const idx = Array.from({ length: ib - ia + 1 }, (_, k) => ia + k).sort((p, q) => ccf2[p] - ccf2[q]);
  const sorted = idx.map((i) => ccf2[i]);
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(sorted.length * p / 100) - 1))];
  const ave = pct(50), rms = pct(84) - ave;
  const cands: { snr: number; dt: number; f: number; i: number }[] = [];
  for (let jj = 1; jj <= 20 && rms > 0; jj++) {
    const kk = idx.length - jj;
    if (kk < 0) break;
    const i = idx[kk];
    let big = -Infinity; for (let t = Math.max(1, i - mode); t <= Math.min(iz, i + mode); t++) big = Math.max(big, ccf2[t]);
    if (ccf2[i] !== big) continue;
    const snr = (ccf2[i] - ave) / rms;
    if (snr < 6) break;
    cands.push({ snr, dt: xdt2[i], f: i * df, i });
  }
  cands.sort((p, q) => p.f - q.f);
  for (const c of cands) {
    if (done.some((f) => c.f - f > -baud * mode && c.f - f < 65 * baud * mode)) continue;
    const l = loops(c.dt, c.f);
    if (l) report(l.r, l.dt, l.f);
  }
  return out;
}
