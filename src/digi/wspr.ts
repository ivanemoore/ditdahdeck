// WSPR transmit: message packing (Type 1: call, 4-char grid, dBm; Type 2: call with prefix/suffix; Type 3: hash + 6-char grid), K=32 r=1/2 convolutional code,
// bit-reversal interleaving, sync merge → 162 4-FSK symbols, then audio at 12000/8192 baud.
export const WSPR_SYNC = '110000001000111000100101111000000010010100000010110011010001101000011010101010010010110001101010001000001001001110110011010001110000010100110000000110101100011000';
export const WSPR_BAUD = 12000 / 8192;   // ≈1.4648 baud, tone spacing the same
export const WSPR_SECONDS = 162 / WSPR_BAUD; // ≈110.6 s
export const WSPR_POWERS = [0, 3, 7, 10, 13, 17, 20, 23, 27, 30, 33, 37, 40, 43, 47, 50, 53, 57, 60];

const cc = (c: string) => (c === ' ' ? 36 : /[0-9]/.test(c) ? c.charCodeAt(0) - 48 : c.charCodeAt(0) - 55);

/** Normalise a callsign to WSPR's 6 characters (third character must be a digit). */
export function wsprCall(call: string): string | null {
  let c = call.toUpperCase().trim();
  if (!/^[A-Z0-9]{3,6}$/.test(c)) return null;
  if (!/[0-9]/.test(c[2])) c = ` ${c}`;
  if (c.length > 6 || !/[0-9]/.test(c[2])) return null;
  c = c.padEnd(6, ' ');
  if (!/[A-Z0-9 ]/.test(c[0]) || !/[A-Z0-9]/.test(c[1]) || !/[A-Z ]{3}/.test(c.slice(3))) return null;
  return c;
}

/** Bob Jenkins' lookup3 hashlittle, as WSJT-X's nhash: WSPR Type 3 messages carry a 15-bit hash of the callsign. */
export function nhash(text: string, initval = 146): number {
  const k = Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);
  let len = k.length;
  let a = (0xdeadbeef + len + initval) >>> 0, b = a, c = a;
  const rot = (x: number, n: number) => ((x << n) | (x >>> (32 - n))) >>> 0;
  const mix = () => {
    a = (a - c) >>> 0; a = (a ^ rot(c, 4)) >>> 0; c = (c + b) >>> 0;
    b = (b - a) >>> 0; b = (b ^ rot(a, 6)) >>> 0; a = (a + c) >>> 0;
    c = (c - b) >>> 0; c = (c ^ rot(b, 8)) >>> 0; b = (b + a) >>> 0;
    a = (a - c) >>> 0; a = (a ^ rot(c, 16)) >>> 0; c = (c + b) >>> 0;
    b = (b - a) >>> 0; b = (b ^ rot(a, 19)) >>> 0; a = (a + c) >>> 0;
    c = (c - b) >>> 0; c = (c ^ rot(b, 4)) >>> 0; b = (b + a) >>> 0;
  };
  let o = 0;
  const w = (i: number) => (k[o + i] | (k[o + i + 1] << 8) | (k[o + i + 2] << 16) | (k[o + i + 3] << 24)) >>> 0;
  while (len > 12) { a = (a + w(0)) >>> 0; b = (b + w(4)) >>> 0; c = (c + w(8)) >>> 0; mix(); len -= 12; o += 12; }
  if (len === 0) return c;
  const t = (i: number, sh: number) => (i < len ? (k[o + i] << sh) >>> 0 : 0);
  c = (c + t(8, 0) + t(9, 8) + t(10, 16) + t(11, 24)) >>> 0;
  b = (b + t(4, 0) + t(5, 8) + t(6, 16) + t(7, 24)) >>> 0;
  a = (a + t(0, 0) + t(1, 8) + t(2, 16) + t(3, 24)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 14)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rot(c, 11)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rot(a, 25)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 16)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rot(c, 4)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rot(a, 14)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 24)) >>> 0;
  return c;
}
/** The 15-bit callsign hash used by Type 3 messages. */
export const wsprHash = (call: string) => nhash(call.toUpperCase()) & 32767;

function packCall(c6: string): number {
  let n = cc(c6[0]);
  n = n * 36 + cc(c6[1]);
  n = n * 10 + cc(c6[2]);
  n = n * 27 + (cc(c6[3]) - 10);
  n = n * 27 + (cc(c6[4]) - 10);
  n = n * 27 + (cc(c6[5]) - 10);
  return n;
}
const ch37 = (c: string) => (/[0-9]/.test(c) ? c.charCodeAt(0) - 48 : /[A-Z]/.test(c) ? c.charCodeAt(0) - 55 : 36);

/** Can this call go in a Type 2 message? A 1–3 character prefix, or a 1-character or 2-digit suffix, on a plain call. */
export function wsprCompound(call: string): { base: string; n3: number } | null {
  const c = call.toUpperCase().trim();
  let m: RegExpExecArray | null;
  if ((m = /^([A-Z0-9]{1,3})\/([A-Z0-9]{3,6})$/.exec(c)) && wsprCall(m[2])) {
    let n3 = m[1].length === 1 ? 37 * 36 + 36 : m[1].length === 2 ? 36 : 0;
    for (const x of m[1]) n3 = 37 * n3 + ch37(x);
    return { base: m[2], n3 };
  }
  if ((m = /^([A-Z0-9]{3,6})\/([A-Z0-9])$/.exec(c)) && wsprCall(m[1])) return { base: m[1], n3: 60000 + ch37(m[2]) };
  if ((m = /^([A-Z0-9]{3,6})\/([0-9]{2})$/.exec(c)) && wsprCall(m[1])) return { base: m[1], n3: 60000 + 26 + Number(m[2]) };
  return null;
}

/** Which WSPR messages to send, in turn, for this call and grid (as WSJT-X does):
 *  - plain call, 4-character grid: Type 1 every time;
 *  - plain call, 6-character grid: Type 1 and Type 3 (hash + 6-character grid) alternately;
 *  - call with a prefix or suffix: Type 2 (full call + power), and Type 3 when there's a 6-character grid. */
export function wsprPlan(call: string, grid: string, dbm: number): { type: 1 | 2 | 3; symbols: number[] }[] {
  const c = call.toUpperCase().trim();
  const g = grid.toUpperCase().trim();
  if (!WSPR_POWERS.includes(dbm)) throw new Error('WSPR power must be one of 0, 3, 7, 10 … 60 dBm');
  const g4 = g.slice(0, 4);
  if (!/^[A-R]{2}[0-9]{2}$/.test(g4)) throw new Error('WSPR needs a grid, e.g. DM43 or DM43cf');
  const g6 = /^[A-R]{2}[0-9]{2}[A-X]{2}$/.test(g.slice(0, 6)) ? g.slice(0, 6) : '';
  const out: { type: 1 | 2 | 3; symbols: number[] }[] = [];
  const plain = wsprCall(c);
  if (plain) out.push({ type: 1, symbols: wsprSymbols(c, g4, dbm) });
  else {
    const x = wsprCompound(c);
    if (!x) throw new Error('WSPR can send a call with a prefix of up to 3 characters (PJ4/K1ABC) or a suffix of 1 character or 2 digits (K1ABC/P, K1ABC/12)');
    const nadd = Math.floor(x.n3 / 32768);
    out.push({ type: 2, symbols: wsprEncode(packCall(wsprCall(x.base)!), (x.n3 % 32768) * 128 + dbm + 1 + nadd + 64) });
  }
  if (g6) {
    // Type 3: the 6-character grid in the call field (first letter moved to the end), hash and −(power+1)
    out.push({ type: 3, symbols: wsprEncode(packCall(g6.slice(1) + g6[0]), wsprHash(c) * 128 - (dbm + 1) + 64) });
  }
  return out;
}

/** Type 1: plain call, 4-character grid, power. */
export function wsprSymbols(call: string, grid: string, dbm: number): number[] {
  const c = wsprCall(call);
  if (!c) throw new Error('WSPR needs a plain callsign (no /P or prefixes) with a digit as its 2nd or 3rd character');
  const g = grid.toUpperCase().slice(0, 4);
  if (!/^[A-R]{2}[0-9]{2}$/.test(g)) throw new Error('WSPR needs a 4-character grid, e.g. DM43');
  if (!WSPR_POWERS.includes(dbm)) throw new Error('WSPR power must be one of 0, 3, 7, 10 … 60 dBm');
  const m = ((179 - 10 * (g.charCodeAt(0) - 65) - (g.charCodeAt(2) - 48)) * 180 + 10 * (g.charCodeAt(1) - 65) + (g.charCodeAt(3) - 48)) * 128 + dbm + 64;
  return wsprEncode(packCall(c), m);
}

/** 28 bits of n and 22 bits of m → 162 channel symbols. */
export function wsprEncode(n: number, m: number): number[] {
  // 28 bits of n then 22 bits of m, then 31 zeros
  const bits: number[] = [];
  for (let i = 27; i >= 0; i--) bits.push(Math.floor(n / 2 ** i) % 2);
  for (let i = 21; i >= 0; i--) bits.push(Math.floor(m / 2 ** i) % 2);
  for (let i = 0; i < 31; i++) bits.push(0);
  const parity = (v: number) => { v ^= v >>> 16; v ^= v >>> 8; v ^= v >>> 4; v ^= v >>> 2; v ^= v >>> 1; return v & 1; };
  let r0 = 0, r1 = 0;
  const coded: number[] = [];
  for (const b of bits) {
    r0 = ((r0 << 1) | b) >>> 0; r1 = ((r1 << 1) | b) >>> 0;
    coded.push(parity((r0 & 0xf2d05351) >>> 0), parity((r1 & 0xe4613c47) >>> 0));
  }
  const inter = new Array<number>(162);
  let p = 0;
  for (let i = 0; i < 256 && p < 162; i++) {
    let j = 0;
    for (let k = 0; k < 8; k++) if (i & (1 << k)) j |= 1 << (7 - k);
    if (j < 162) inter[j] = coded[p++];
  }
  return inter.map((d, i) => Number(WSPR_SYNC[i]) + 2 * d);
}

/** WSPR audio: 4 tones 1.4648 Hz apart around `centerHz` (1400–1600 is the usual window). */
export function wsprAudio(symbols: number[], centerHz: number, sampleRate: number, amp = 0.8): Float32Array {
  const sps = sampleRate * 8192 / 12000;
  const out = new Float32Array(Math.ceil(symbols.length * sps));
  let ph = 0;
  for (let n = 0; n < out.length; n++) {
    const s = symbols[Math.min(symbols.length - 1, Math.floor(n / sps))];
    ph += (2 * Math.PI * (centerHz + (s - 1.5) * WSPR_BAUD)) / sampleRate;
    if (ph > 2 * Math.PI) ph -= 2 * Math.PI;
    const edge = Math.min(1, n / (sampleRate * 0.02), (out.length - n) / (sampleRate * 0.02));
    out[n] = amp * edge * Math.sin(ph);
  }
  return out;
}

/** Nearest legal WSPR power for a number of watts. */
export function wattsToDbm(w: number): number {
  const d = 10 * Math.log10(Math.max(0.001, w) * 1000);
  return WSPR_POWERS.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
}

/** Next WSPR start (even UTC minute + 1 s). */
export function nextWsprStart(now = Date.now()): number {
  const t = Math.floor(now / 120_000) * 120_000 + 1000;
  return t > now ? t : t + 120_000;
}

/** WSPR dial frequencies (USB dial; the 200 Hz window is 1400–1600 Hz audio). */
export const WSPR_DIALS: Record<string, number> = {
  '160': 1_836_600, '80': 3_568_600, '60': 5_364_700, '40': 7_038_600, '30': 10_138_700, '20': 14_095_600,
  '17': 18_104_600, '15': 21_094_600, '12': 24_924_600, '10': 28_124_600, '6': 50_293_000,
  '2': 144_489_000,
};

/** Milliseconds until the next WSPR start (1 s after an even minute), for a radio started by hand (UV-K5 T.WSPR). */
export function wsprPressIn(nowMs: number): number {
  const next = Math.ceil((nowMs - 1000) / 120_000) * 120_000 + 1000;
  return next - nowMs;
}
/** A countdown as m:ss, rounded up to the whole second. */
export function mss(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
