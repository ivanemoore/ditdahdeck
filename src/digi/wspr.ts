// WSPR transmit: message packing (Type 1: call, 4-char grid, dBm), K=32 r=1/2 convolutional code,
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

export function wsprSymbols(call: string, grid: string, dbm: number): number[] {
  const c = wsprCall(call);
  if (!c) throw new Error('WSPR needs a plain callsign (no /P or prefixes) with a digit as its 2nd or 3rd character');
  const g = grid.toUpperCase().slice(0, 4);
  if (!/^[A-R]{2}[0-9]{2}$/.test(g)) throw new Error('WSPR needs a 4-character grid, e.g. DM43');
  if (!WSPR_POWERS.includes(dbm)) throw new Error('WSPR power must be one of 0, 3, 7, 10 … 60 dBm');
  let n = cc(c[0]);
  n = n * 36 + cc(c[1]);
  n = n * 10 + cc(c[2]);
  n = n * 27 + (cc(c[3]) - 10);
  n = n * 27 + (cc(c[4]) - 10);
  n = n * 27 + (cc(c[5]) - 10);
  const m = ((179 - 10 * (g.charCodeAt(0) - 65) - (g.charCodeAt(2) - 48)) * 180 + 10 * (g.charCodeAt(1) - 65) + (g.charCodeAt(3) - 48)) * 128 + dbm + 64;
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
  '160': 1_836_600, '80': 3_568_600, '60': 5_287_200, '40': 7_038_600, '30': 10_138_700, '20': 14_095_600,
  '17': 18_104_600, '15': 21_094_600, '12': 24_924_600, '10': 28_124_600, '6': 50_293_000,
};
