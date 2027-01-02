// FT8's 79 tones for a message (0–7 each), for radios that make the FT8 signal themselves from the tone numbers
// rather than from audio (the Quansheng UV-K5 with the CEC firmware). The standard FT8 encoding, as in WSJT-X and
// ft8_lib: 77 message bits, a 14-bit CRC, the LDPC(174,91) parity, Gray-coded 3-bit symbols, and the Costas sync
// arrays at symbols 0–6, 36–42 and 72–78.
import { gHex } from './constants';
import { pack77 } from './pack_jt77';

const COSTAS = [3, 1, 4, 0, 6, 5, 2];
const GRAY = [0, 1, 3, 2, 5, 6, 4, 7];

/** The CRC-14 (polynomial 0x2757) over the 77 message bits padded with zeros to 82 bits, as WSJT-X computes it. */
export function crc14(bits77: ArrayLike<number>): number {
  let r = 0;
  for (let i = 0; i < 82; i++) {
    const bit = i < 77 ? bits77[i] & 1 : 0;
    const top = ((r >> 13) & 1) ^ bit;
    r = (r << 1) & 0x3fff;
    if (top) r ^= 0x2757;
  }
  return r;
}

let G: Uint8Array[] | null = null;
/** The generator matrix: 83 rows of 91 bits (from the hex rows, 23 digits each = 92 bits, the last one unused). */
function generator(): Uint8Array[] {
  if (G) return G;
  G = gHex.map((h) => {
    const row = new Uint8Array(91);
    for (let j = 0; j < 91; j++) row[j] = (parseInt(h[j >> 2], 16) >> (3 - (j & 3))) & 1;
    return row;
  });
  return G;
}

/** The 174-bit codeword for 77 message bits: the 91 bits (message + CRC) then 83 parity bits. */
export function ft8Codeword(bits77: ArrayLike<number>): Uint8Array {
  const m = new Uint8Array(91);
  for (let i = 0; i < 77; i++) m[i] = bits77[i] & 1;
  const crc = crc14(bits77);
  for (let i = 0; i < 14; i++) m[77 + i] = (crc >> (13 - i)) & 1;
  const cw = new Uint8Array(174);
  cw.set(m);
  generator().forEach((row, i) => {
    let p = 0;
    for (let j = 0; j < 91; j++) p ^= row[j] & m[j];
    cw[91 + i] = p;
  });
  return cw;
}

/** The 79 tones for an FT8 message; null if it can't be packed. */
export function ft8Tones(msg: string): number[] | null {
  let bits: number[];
  try { bits = pack77(msg.trim().toUpperCase()); } catch { return null; }
  if (bits.length !== 77) return null;
  const cw = ft8Codeword(bits);
  const tones: number[] = [];
  let k = 0;
  for (let t = 0; t < 79; t++) {
    if (t < 7) tones.push(COSTAS[t]);
    else if (t >= 36 && t < 43) tones.push(COSTAS[t - 36]);
    else if (t >= 72) tones.push(COSTAS[t - 72]);
    else { tones.push(GRAY[(cw[k] << 2) | (cw[k + 1] << 1) | cw[k + 2]]); k += 3; }
  }
  return tones;
}
