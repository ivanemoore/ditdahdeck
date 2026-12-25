// JS8: encoder and decoder, a TypeScript port of JS8Call's JS8.cpp (Allan Bazinet W6BAZ's C++ conversion of the
// Fortran genjs8/js8dec, GPL-3.0, like DitDahDeck). Same steps, same constants:
//  - 87 bits = 12 six-bit characters (72 bits) + 3-bit frame type + CRC-12; LDPC (174,87); 79 8-FSK symbols:
//    Costas array, 29 parity symbols, Costas, 29 data symbols, Costas. No Gray code.
//  - Decoding: symbol spectra (Nuttall window), a polynomial noise baseline, a Costas sync search over frequency and
//    time, then per candidate: downsample to ~32 samples a symbol, refine time and frequency, soft bits, belief
//    propagation, CRC check, and subtraction of the decoded signal before the next pass.
import { fftOf } from './fft';

export interface Js8Submode {
  name: 'Normal' | 'Fast' | 'Turbo' | 'Slow' | 'Ultra';
  /** JS8Call's submode number (0 Normal, 1 Fast, 2 Turbo, 4 Slow, 8 Ultra). */
  id: number;
  costas: 'original' | 'modified';
  /** Samples a symbol at 12 kHz. */
  nsps: number;
  /** Cycle length, seconds. */
  txSeconds: number;
  /** Transmission starts this long after the cycle starts. */
  startDelayMs: number;
  ndownsps: number; ndd: number; jz: number; astart: number; basesub: number; azFactor: number;
}

export const JS8_SUBMODES: Record<Js8Submode['name'], Js8Submode> = {
  Normal: { name: 'Normal', id: 0, costas: 'original', nsps: 1920, txSeconds: 15, startDelayMs: 500, ndownsps: 32, ndd: 100, jz: 62, astart: 0.5, basesub: 40, azFactor: 0.64 },
  Fast: { name: 'Fast', id: 1, costas: 'modified', nsps: 1200, txSeconds: 10, startDelayMs: 200, ndownsps: 20, ndd: 100, jz: 144, astart: 0.2, basesub: 39, azFactor: 0.8 },
  Turbo: { name: 'Turbo', id: 2, costas: 'modified', nsps: 600, txSeconds: 6, startDelayMs: 100, ndownsps: 12, ndd: 120, jz: 172, astart: 0.1, basesub: 38, azFactor: 0.6 },
  Slow: { name: 'Slow', id: 4, costas: 'modified', nsps: 3840, txSeconds: 30, startDelayMs: 500, ndownsps: 32, ndd: 94, jz: 32, astart: 0.5, basesub: 42, azFactor: 0.64 },
  Ultra: { name: 'Ultra', id: 8, costas: 'modified', nsps: 384, txSeconds: 4, startDelayMs: 100, ndownsps: 12, ndd: 125, jz: 250, astart: 0.1, basesub: 36, azFactor: 0.64 },
};

export const COSTAS: Record<Js8Submode['costas'], number[][]> = {
  original: [[4, 2, 5, 6, 1, 3, 0], [4, 2, 5, 6, 1, 3, 0], [4, 2, 5, 6, 1, 3, 0]],
  modified: [[0, 6, 2, 3, 5, 4, 1], [1, 5, 0, 2, 3, 6, 4], [2, 5, 0, 6, 4, 1, 3]],
};

const N = 174, K = 87, M = N - K, ND = 58, NN = 79;
const ASYNCMIN = 1.5, NFSRCH = 5, NMAXCAND = 300, NFILT = 1400, NROWS = 8, NFOS = 2, NSSY = 4, NP = 3200, NP2G = 2812;
const TAU = 2 * Math.PI;

/** JS8's 64-character frame alphabet. */
export const JS8_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-+';

// ---- CRC-12 (boost::augmented_crc<12, 0xc06> ^ 42) ----
export function crc12(bytes: Uint8Array): number {
  let crc = 0;
  for (const b of bytes) {
    for (let k = 7; k >= 0; k--) {
      const top = (crc >> 11) & 1;
      crc = ((crc << 1) | ((b >> k) & 1)) & 0xfff;
      if (top) crc ^= 0xc06;
    }
  }
  return crc ^ 42;
}

// ---- LDPC (174,87) ----
const PARITY_HEX = [
  '23bba830e23b6b6f50982e', '1f8e55da218c5df3309052', 'ca7b3217cd92bd59a5ae20', '56f78313537d0f4382964e', '6be396b5e2e819e373340c', '293548a138858328af4210',
  'cb6c6afcdc28bb3f7c6e86', '3f2a86f5c5bd225c961150', '849dd2d63673481860f62c', '56cdaec6e7ae14b43feeee', '04ef5cfa3766ba778f45a4', 'c525ae4bd4f627320a3974',
  '41fd9520b2e4abeb2f989c', '7fb36c24085a34d8c1dbc4', '40fc3e44bb7d2bb2756e44', 'd38ab0a1d2e52a8ec3bc76', '3d0f929ef3949bd84d4734', '45d3814f504064f80549ae',
  'f14dbf263825d0bd04b05e', 'db714f8f64e8ac7af1a76e', '8d0274de71e7c1a8055eb0', '51f81573dd4049b082de14', 'd8f937f31822e57c562370', 'b6537f417e61d1a7085336',
  'ecbd7c73b9cd34c3720c8a', '3d188ea477f6fa41317a4e', '1ac4672b549cd6dba79bcc', 'a377253773ea678367c3f6', '0dbd816fba1543f721dc72', 'ca4186dd44c3121565cf5c',
  '29c29dba9c545e267762fe', '1616d78018d0b4745ca0f2', 'fe37802941d66dde02b99c', 'a9fa8e50bcb032c85e3304', '83f640f1a48a8ebc0443ea', '3776af54ccfbae916afde6',
  'a8fc906976c35669e79ce0', 'f08a91fb2e1f78290619a8', 'cc9da55fe046d0cb3a770c', 'd36d662a69ae24b74dcbd8', '40907b01280f03c0323946', 'd037db825175d851f3af00',
  '1bf1490607c54032660ede', '0af7723161ec223080be86', 'eca9afa0f6b01d92305edc', '7a8dec79a51e8ac5388022', '9059dfa2bb20ef7ef73ad4', '6abb212d9739dfc02580f2',
  'f6ad4824b87c80ebfce466', 'd747bfc5fd65ef70fbd9bc', '612f63acc025b6ab476f7c', '05209a0abb530b9e7e34b0', '45b7ab6242b77474d9f11a', '6c280d2a0523d9c4bc5946',
  'f1627701a2d692fd9449e6', '8d9071b7e7a6a2eed6965e', 'bf4f56e073271f6ab4bf80', 'c0fc3ec4fb7d2bb2756644', '57da6d13cb96a7689b2790', 'a9fa2eefa6f8796a355772',
  '164cc861bdd803c547f2ac', 'cc6de59755420925f90ed2', 'a0c0033a52ab6299802fd2', 'b274db8abd3c6f396ea356', '97d4169cb33e7435718d90', '81cfc6f18c35b1e1f17114',
  '481a2a0df8a23583f82d6c', '081c29a10d468ccdbcecb6', '2c4142bf42b01e71076acc', 'a6573f3dc8b16c9d19f746', 'c87af9a5d5206abca532a8', '012dee2198eba82b19a1da',
  'b1ca4ea2e3d173bad4379c', 'b33ec97be83ce413f9acc8', '5b0f7742bca86b8012609a', '37d8e0af9258b9e8c5f9b2', '35ad3fb0faeb5f1b0c30dc', '6114e08483043fd3f38a8a',
  'cd921fdf59e882683763f6', '95e45ecd0135aca9d6e6ae', '2e547dd7a05f6597aac516', '14cd0f642fc0c5fe3a65ca', '3a0a1dfd7eee29c2e827e0', 'c8b5dffc335095dcdcaf2a',
  '3dd01a59d86310743ec752', '8abdb889efbe39a510a118', '3f231f212055371cf3e2a2',
];
/** parity[i] lists the message bits summed for parity bit i. */
const PARITY: number[][] = PARITY_HEX.map((h) => {
  const cols: number[] = [];
  for (let c = 0; c < 87; c++) if ((parseInt(h[c >> 2], 16) >> (3 - (c & 3))) & 1) cols.push(c);
  return cols;
});

const MN: number[][] = [
  [0, 24, 68], [1, 4, 72], [2, 31, 67], [3, 50, 60], [5, 62, 69], [6, 32, 78], [7, 49, 85], [8, 36, 42], [9, 40, 64], [10, 13, 63], [11, 74, 76], [12, 22, 80],
  [14, 15, 81], [16, 55, 65], [17, 52, 59], [18, 30, 51], [19, 66, 83], [20, 28, 71], [21, 23, 43], [25, 34, 75], [26, 35, 37], [27, 39, 41], [29, 53, 54], [33, 48, 86],
  [38, 56, 57], [44, 73, 82], [45, 61, 79], [46, 47, 84], [58, 70, 77], [0, 49, 52], [1, 46, 83], [2, 24, 78], [3, 5, 13], [4, 6, 79], [7, 33, 54], [8, 35, 68],
  [9, 42, 82], [10, 22, 73], [11, 16, 43], [12, 56, 75], [14, 26, 55], [15, 27, 28], [17, 18, 58], [19, 39, 62], [20, 34, 51], [21, 53, 63], [23, 61, 77], [25, 31, 76],
  [29, 71, 84], [30, 64, 86], [32, 38, 50], [36, 47, 74], [37, 69, 70], [40, 41, 67], [44, 66, 85], [45, 80, 81], [48, 65, 72], [57, 59, 65], [60, 64, 84], [0, 13, 20],
  [1, 12, 58], [2, 66, 81], [3, 31, 72], [4, 35, 53], [5, 42, 45], [6, 27, 74], [7, 32, 70], [8, 48, 75], [9, 57, 63], [10, 47, 67], [11, 18, 44], [14, 49, 60],
  [15, 21, 25], [16, 71, 79], [17, 39, 54], [19, 34, 50], [22, 24, 33], [23, 62, 86], [26, 38, 73], [28, 77, 82], [29, 69, 76], [30, 68, 83], [21, 36, 85], [37, 40, 80],
  [41, 43, 56], [46, 52, 61], [51, 55, 78], [59, 74, 80], [0, 38, 76], [1, 15, 40], [2, 30, 53], [3, 35, 77], [4, 44, 64], [5, 56, 84], [6, 13, 48], [7, 20, 45],
  [8, 14, 71], [9, 19, 61], [10, 16, 70], [11, 33, 46], [12, 67, 85], [17, 22, 42], [18, 63, 72], [23, 47, 78], [24, 69, 82], [25, 79, 86], [26, 31, 39], [27, 55, 68],
  [28, 62, 65], [29, 41, 49], [32, 36, 81], [34, 59, 73], [37, 54, 83], [43, 51, 60], [50, 52, 71], [57, 58, 66], [46, 55, 75], [0, 18, 36], [1, 60, 74], [2, 7, 65],
  [3, 59, 83], [4, 33, 38], [5, 25, 52], [6, 31, 56], [8, 51, 66], [9, 11, 14], [10, 50, 68], [12, 13, 64], [15, 30, 42], [16, 19, 35], [17, 79, 85], [20, 47, 58],
  [21, 39, 45], [22, 32, 61], [23, 29, 73], [24, 41, 63], [26, 48, 84], [27, 37, 72], [28, 43, 80], [34, 67, 69], [40, 62, 75], [44, 48, 70], [49, 57, 86], [47, 53, 82],
  [12, 54, 78], [76, 77, 81], [0, 1, 23], [2, 5, 74], [3, 55, 86], [4, 43, 52], [6, 49, 82], [7, 9, 27], [8, 54, 61], [10, 28, 66], [11, 32, 39], [13, 15, 19],
  [14, 34, 72], [16, 30, 38], [17, 35, 56], [18, 45, 75], [20, 41, 83], [21, 33, 58], [22, 25, 60], [24, 59, 64], [26, 63, 79], [29, 36, 65], [31, 44, 71], [37, 50, 85],
  [40, 76, 78], [42, 55, 67], [46, 73, 81], [39, 51, 77], [53, 60, 70], [45, 57, 68],
];
/** Check node neighbours (the bits each parity check covers). */
const NM: number[][] = [
  [0, 29, 59, 88, 117, 146], [1, 30, 60, 89, 118, 146], [2, 31, 61, 90, 119, 147], [3, 32, 62, 91, 120, 148], [1, 33, 63, 92, 121, 149], [4, 32, 64, 93, 122, 147],
  [5, 33, 65, 94, 123, 150], [6, 34, 66, 95, 119, 151], [7, 35, 67, 96, 124, 152], [8, 36, 68, 97, 125, 151], [9, 37, 69, 98, 126, 153], [10, 38, 70, 99, 125, 154],
  [11, 39, 60, 100, 127, 144], [9, 32, 59, 94, 127, 155], [12, 40, 71, 96, 125, 156], [12, 41, 72, 89, 128, 155], [13, 38, 73, 98, 129, 157], [14, 42, 74, 101, 130, 158],
  [15, 42, 70, 102, 117, 159], [16, 43, 75, 97, 129, 155], [17, 44, 59, 95, 131, 160], [18, 45, 72, 82, 132, 161], [11, 37, 76, 101, 133, 162], [18, 46, 77, 103, 134, 146],
  [0, 31, 76, 104, 135, 163], [19, 47, 72, 105, 122, 162], [20, 40, 78, 106, 136, 164], [21, 41, 65, 107, 137, 151], [17, 41, 79, 108, 138, 153], [22, 48, 80, 109, 134, 165],
  [15, 49, 81, 90, 128, 157], [2, 47, 62, 106, 123, 166], [5, 50, 66, 110, 133, 154], [23, 34, 76, 99, 121, 161], [19, 44, 75, 111, 139, 156], [20, 35, 63, 91, 129, 158],
  [7, 51, 82, 110, 117, 165], [20, 52, 83, 112, 137, 167], [24, 50, 78, 88, 121, 157], [21, 43, 74, 106, 132, 154, 171], [8, 53, 83, 89, 140, 168], [21, 53, 84, 109, 135, 160],
  [7, 36, 64, 101, 128, 169], [18, 38, 84, 113, 138, 149], [25, 54, 70, 92, 141, 166], [26, 55, 64, 95, 132, 159, 173], [27, 30, 85, 99, 116, 170], [27, 51, 69, 103, 131, 143],
  [23, 56, 67, 94, 136, 141], [6, 29, 71, 109, 142, 150], [3, 50, 75, 114, 126, 167], [15, 44, 86, 113, 124, 171], [14, 29, 85, 114, 122, 149], [22, 45, 63, 90, 143, 172],
  [22, 34, 74, 112, 144, 152], [13, 40, 86, 107, 116, 148, 169], [24, 39, 84, 93, 123, 158], [24, 57, 68, 115, 142, 173], [28, 42, 60, 115, 131, 161], [14, 57, 87, 111, 120, 163],
  [3, 58, 71, 113, 118, 162, 172], [26, 46, 85, 97, 133, 152], [4, 43, 77, 108, 140], [9, 45, 68, 102, 135, 164], [8, 49, 58, 92, 127, 163], [13, 56, 57, 108, 119, 165],
  [16, 54, 61, 115, 124, 153], [2, 53, 69, 100, 139, 169], [0, 35, 81, 107, 126, 173], [4, 52, 80, 104, 139], [28, 52, 66, 98, 141, 172], [17, 48, 73, 96, 114, 166],
  [1, 56, 62, 102, 137, 156], [25, 37, 78, 111, 134, 170], [10, 51, 65, 87, 118, 147], [19, 39, 67, 116, 140, 159], [10, 47, 80, 88, 145, 168], [28, 46, 79, 91, 145, 171],
  [5, 31, 86, 103, 144, 168], [26, 33, 73, 105, 130, 164], [11, 55, 83, 87, 138], [12, 55, 61, 110, 145, 170], [25, 36, 79, 104, 143, 150], [16, 30, 81, 112, 120, 160],
  [27, 48, 58, 93, 136], [6, 54, 82, 100, 130, 167], [23, 49, 77, 105, 142, 148],
];

/** Belief propagation: returns hard errors and fills `decoded` (the 87 message bits), or -1. */
function bpdecode174(llr: Float64Array, decoded: Int8Array, cw: Int8Array): number {
  const tov = new Float64Array(N * 3), toc = new Float64Array(M * 7), tanhtoc = new Float64Array(M * 7), zn = new Float64Array(N);
  let ncnt = 0, nclast = 0;
  for (let i = 0; i < M; i++) { const nb = NM[i]; for (let j = 0; j < nb.length; j++) toc[i * 7 + j] = llr[nb[j]]; }
  for (let iter = 0; iter <= 30; iter++) {
    for (let i = 0; i < N; i++) zn[i] = llr[i] + tov[i * 3] + tov[i * 3 + 1] + tov[i * 3 + 2];
    for (let i = 0; i < N; i++) cw[i] = zn[i] > 0 ? 1 : 0;
    let ncheck = 0;
    for (let i = 0; i < M; i++) { let s = 0; for (const b of NM[i]) s += cw[b]; if (s & 1) ncheck++; }
    if (ncheck === 0) {
      for (let i = 0; i < K; i++) decoded[i] = cw[M + i];
      let nerr = 0;
      for (let i = 0; i < N; i++) if ((2 * cw[i] - 1) * llr[i] < 0) nerr++;
      return nerr;
    }
    if (iter > 0) {
      const nd = ncheck - nclast;
      ncnt = nd < 0 ? 0 : ncnt + 1;
      if (ncnt >= 5 && iter >= 10 && ncheck > 15) return -1;
    }
    nclast = ncheck;
    for (let i = 0; i < M; i++) {
      const nb = NM[i];
      for (let j = 0; j < nb.length; j++) {
        const ibj = nb[j];
        let v = zn[ibj];
        for (let k = 0; k < 3; k++) if (MN[ibj][k] === i) v -= tov[ibj * 3 + k];
        toc[i * 7 + j] = v;
      }
    }
    for (let i = 0; i < M * 7; i++) tanhtoc[i] = Math.tanh(-toc[i] / 2);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < 3; j++) {
        const ichk = MN[i][j], nb = NM[ichk];
        let t = 1;
        for (let k = 0; k < nb.length; k++) if (nb[k] !== i) t *= tanhtoc[ichk * 7 + k];
        // atanh(±1) is ±∞; keep it finite as float maths would round it.
        const x = Math.max(-0.9999999, Math.min(0.9999999, -t));
        tov[i * 3 + j] = 2 * Math.atanh(x);
      }
    }
  }
  return -1;
}

function checkCrc12(decoded: Int8Array): boolean {
  const bytes = new Uint8Array(11);
  for (let i = 0; i < K; i++) if (decoded[i]) bytes[i >> 3] |= 1 << (7 - (i & 7));
  const crc = ((bytes[9] & 0x1f) << 7) | (bytes[10] >> 1);
  bytes[9] &= 0xe0; bytes[10] = 0;
  return crc === crc12(bytes);
}

function extractMessage(decoded: Int8Array): string {
  let s = '';
  for (let i = 0; i < 12; i++) {
    let w = 0;
    for (let b = 0; b < 6; b++) w = (w << 1) | decoded[i * 6 + b];
    s += JS8_ALPHABET[w];
  }
  return s;
}

/** The 79 tones for a 12-character frame and its 3-bit type. */
export function js8Encode(type: number, message: string, costas: number[][]): number[] {
  if (message.length !== 12) throw new Error('A JS8 frame is 12 characters');
  const bytes = new Uint8Array(11);
  for (let i = 0, j = 0; i < 12; i += 4, j += 3) {
    let w = 0;
    for (let k = 0; k < 4; k++) {
      const v = JS8_ALPHABET.indexOf(message[i + k]);
      if (v < 0) throw new Error('Invalid character in JS8 frame');
      w = (w << 6) | v;
    }
    bytes[j] = (w >> 16) & 255; bytes[j + 1] = (w >> 8) & 255; bytes[j + 2] = w & 255;
  }
  bytes[9] = (type & 7) << 5;
  const crc = crc12(bytes);
  bytes[9] |= (crc >> 7) & 0x1f;
  bytes[10] = (crc & 0x7f) << 1;
  const bit = (i: number) => (bytes[i >> 3] >> (7 - (i & 7))) & 1;
  const tones = new Array<number>(NN).fill(0);
  for (let c = 0; c < 3; c++) for (let k = 0; k < 7; k++) tones[c * 36 + k] = costas[c][k];
  for (let w = 0; w < 29; w++) {
    let p = 0, d = 0;
    for (let b = 0; b < 3; b++) {
      const i = w * 3 + b;
      let par = 0;
      for (const c of PARITY[i]) par ^= bit(c);
      p = (p << 1) | par;
      d = (d << 1) | bit(i);
    }
    tones[7 + w] = p;
    tones[43 + w] = d;
  }
  return tones;
}

/** Audio for a frame's tones at 12 kHz (or another rate), phase continuous, with short ramps at the ends. */
export function js8Audio(tones: number[], sub: Js8Submode, baseHz: number, rate = 12000, amp = 0.9): Float32Array {
  const nsps = Math.round((sub.nsps * rate) / 12000);
  const baud = 12000 / sub.nsps;
  const out = new Float32Array(tones.length * nsps);
  let ph = 0;
  for (let i = 0; i < tones.length; i++) {
    const dph = (TAU * (baseHz + tones[i] * baud)) / rate;
    for (let k = 0; k < nsps; k++) { out[i * nsps + k] = Math.sin(ph); ph += dph; if (ph > TAU) ph -= TAU; }
  }
  const ramp = Math.min(nsps >> 3, Math.round(rate * 0.004));
  for (let k = 0; k < ramp; k++) { const g = 0.5 - 0.5 * Math.cos((Math.PI * k) / ramp); out[k] *= g; out[out.length - 1 - k] *= g; }
  for (let k = 0; k < out.length; k++) out[k] *= amp;
  return out;
}

export interface Js8Decode {
  /** The 12-character frame. */
  frame: string;
  /** The 3-bit transmission type (first / last / data flags). */
  type: number;
  snr: number;
  /** Seconds from the expected start. */
  dt: number;
  /** Audio offset, Hz. */
  freq: number;
  /** 1 good … 0 poor (from the hard errors). */
  quality: number;
  submode: number;
}

interface Cand { freq: number; step: number; sync: number }

/** Solve a small square system (Gaussian elimination with partial pivoting). */
function solve(A: number[][], y: number[]): number[] {
  const n = y.length, a = A.map((r, i) => [...r, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c] || 1e-30;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c] / d; for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k]; }
  }
  return a.map((r, i) => r[n] / (r[i] || 1e-30));
}

const BASELINE_DEGREE = 5, BASELINE_SAMPLE = 10, BASELINE_MIN = 500, BASELINE_MAX = 2500;
const BASELINE_NODES = Array.from({ length: BASELINE_DEGREE + 1 }, (_, i) => 0.5 * (1 - Math.cos((Math.PI / (2 * (BASELINE_DEGREE + 1))) * (2 * i + 1))));

/** One submode's decoder (a port of JS8Call's DecodeMode<Mode>). */
export class Js8Decoder {
  readonly sub: Js8Submode;
  readonly costas: number[][];
  private nmax: number; private nfft1: number; private nstep: number; private nhsym: number; private ndown: number;
  private nqsymbol: number; private ndfft1: number; private ndfft2: number; private np2: number; private tstep: number;
  private jstrt: number; private df: number; private az: number;
  private nuttal: Float64Array;
  private csyncR: Float64Array[][]; private csyncI: Float64Array[][];
  private filterR: Float64Array; private filterI: Float64Array;
  private dd: Float64Array;
  private s: Float32Array[];
  private savg: Float64Array;
  private bbR: Float64Array; private bbI: Float64Array; // baseband spectrum (ds_cx)
  private cdR: Float64Array; private cdI: Float64Array; // cd0
  private poly: number[] = [];

  constructor(sub: Js8Submode) {
    this.sub = sub;
    this.costas = COSTAS[sub.costas];
    this.nmax = sub.txSeconds * 12000;
    this.nfft1 = sub.nsps * NFOS;
    this.nstep = sub.nsps / NSSY;
    this.nhsym = Math.floor(this.nmax / this.nstep) - 3;
    this.ndown = sub.nsps / sub.ndownsps;
    this.nqsymbol = sub.ndownsps / 4;
    this.ndfft1 = sub.nsps * sub.ndd;
    this.ndfft2 = this.ndfft1 / this.ndown;
    this.np2 = NN * sub.ndownsps;
    this.tstep = this.nstep / 12000;
    this.jstrt = Math.trunc(sub.astart / this.tstep);
    this.df = 12000 / this.nfft1;
    this.az = (12000 / sub.nsps) * sub.azFactor;

    // Nuttall window, normalised as JS8Call does.
    this.nuttal = new Float64Array(this.nfft1);
    let sum = 0;
    for (let i = 0; i < this.nfft1; i++) {
      const v = 0.3635819 - 0.4891775 * Math.cos((2 * Math.PI * i) / this.nfft1) + 0.1365995 * Math.cos((4 * Math.PI * i) / this.nfft1) - 0.0106411 * Math.cos((6 * Math.PI * i) / this.nfft1);
      this.nuttal[i] = v; sum += v;
    }
    for (let i = 0; i < this.nfft1; i++) this.nuttal[i] = (this.nuttal[i] / sum) * this.nfft1 / 300;

    // Costas reference waveforms at the downsampled rate.
    this.csyncR = []; this.csyncI = [];
    for (let c = 0; c < 3; c++) {
      this.csyncR.push([]); this.csyncI.push([]);
      for (let i = 0; i < 7; i++) {
        const r = new Float64Array(sub.ndownsps), im = new Float64Array(sub.ndownsps);
        const dphi = (TAU * this.costas[c][i]) / sub.ndownsps;
        for (let j = 0; j < sub.ndownsps; j++) { r[j] = Math.cos(dphi * j); im[j] = Math.sin(dphi * j); }
        this.csyncR[c].push(r); this.csyncI[c].push(im);
      }
    }

    // Subtraction low-pass filter (cos² window), in the frequency domain.
    this.filterR = new Float64Array(this.nmax); this.filterI = new Float64Array(this.nmax);
    sum = 0;
    const win = new Float64Array(NFILT + 1);
    for (let j = -NFILT / 2; j <= NFILT / 2; j++) { const v = Math.cos((Math.PI * j) / NFILT) ** 2; win[j + NFILT / 2] = v; sum += v; }
    // rotate left by NFILT/2 within the first NFILT+1 elements
    for (let k = 0; k <= NFILT; k++) this.filterR[k] = win[(k + NFILT / 2) % (NFILT + 1)] / sum;
    fftOf(this.nmax).forward(this.filterR, this.filterI);
    for (let i = 0; i < this.nmax; i++) { this.filterR[i] /= this.nmax; this.filterI[i] /= this.nmax; }

    this.dd = new Float64Array(this.nmax);
    this.s = Array.from({ length: sub.nsps }, () => new Float32Array(this.nhsym));
    this.savg = new Float64Array(sub.nsps);
    this.bbR = new Float64Array(this.ndfft1); this.bbI = new Float64Array(this.ndfft1);
    this.cdR = new Float64Array(Math.max(NP, this.ndfft2)); this.cdI = new Float64Array(Math.max(NP, this.ndfft2));
  }

  /** Samples one cycle holds (12 kHz). */
  get samples() { return this.nmax; }

  private evaluate(x: number): number {
    let v = 0, p = 1;
    for (const c of this.poly) { v += c * p; p *= x; }
    return v;
  }

  private baseline(ia: number, ib: number) {
    const bmin = Math.round(BASELINE_MIN / this.df), bmax = Math.round(BASELINE_MAX / this.df);
    const size = bmax - bmin + 1, arm = Math.floor(size / (2 * BASELINE_NODES.length));
    const db = new Float64Array(size);
    for (let i = 0; i < size; i++) db[i] = 10 * Math.log10(this.savg[bmin + i]);
    const px: number[] = [], py: number[] = [];
    for (const nodeFrac of BASELINE_NODES) {
      const node = size * nodeFrac;
      const base = Math.round(node);
      const lo = Math.max(0, Math.min(size, base - arm)), hi = Math.max(0, Math.min(size, base + arm));
      const span = Array.from(db.subarray(lo, hi)).sort((a, b) => a - b);
      const n = Math.floor((span.length * BASELINE_SAMPLE) / 100);
      px.push(node); py.push(span[n] ?? 0);
    }
    const V = px.map((x) => Array.from({ length: px.length }, (_, k) => x ** k));
    this.poly = solve(V, py);
    this.savg.fill(0);
    const last = size - 1;
    for (let i = ia; i <= ib; i++) this.savg[i] = this.evaluate(((i - ia) * last) / (ib - ia)) + 0.65;
  }

  private syncjs8(nfa: number, nfb: number): Cand[] {
    const { nfft1, nstep, nhsym, nmax } = this;
    const nsps = this.sub.nsps;
    this.savg.fill(0);
    const fft = fftOf(nfft1);
    const re = new Float64Array(nfft1), im = new Float64Array(nfft1);
    for (let j = 0; j < nhsym; j++) {
      const ia = j * nstep, ib = ia + nfft1;
      if (ib > nmax) break;
      for (let k = 0; k < nfft1; k++) { re[k] = this.dd[ia + k] * this.nuttal[k]; im[k] = 0; }
      fft.forward(re, im);
      for (let i = 0; i < nsps; i++) { const p = re[i] * re[i] + im[i] * im[i]; this.s[i][j] = p; this.savg[i] += p; }
    }
    const nwin = nfb - nfa;
    if (nfa < 100) { nfa = 100; if (nwin < 100) nfb = nfa + nwin; }
    if (nfb > 4910) { nfb = 4910; if (nwin < 100) nfa = nfb - nwin; }
    const ia = Math.max(0, Math.round(nfa / this.df)), ib = Math.round(nfb / this.df);
    this.baseline(ia, ib);

    const C = this.costas, jz = this.sub.jz, s = this.s;
    const all: Cand[] = [];
    const t0 = [0, 0, 0], t1 = [0, 0, 0];
    for (let i = ia; i <= ib; i++) {
      let maxV = -Infinity, maxJ = -jz;
      for (let j = -jz; j <= jz; j++) {
        t0[0] = t0[1] = t0[2] = 0; t1[0] = t1[1] = t1[2] = 0;
        for (let p = 0; p < 3; p++) {
          for (let n = 0; n < 7; n++) {
            const off = j + this.jstrt + NSSY * n + p * 36 * NSSY;
            if (off >= 0 && off < nhsym) {
              t0[p] += s[i + NFOS * C[p][n]][off];
              for (let f = 0; f < 7; f++) t1[p] += s[i + NFOS * f][off];
            }
          }
        }
        const cs = (a: number, b: number) => { let tx = 0, tt = 0; for (let k = a; k <= b; k++) { tx += t0[k]; tt += t1[k]; } return tx / ((tt - tx) / 6); };
        const v = Math.max(cs(0, 2), cs(0, 1), cs(1, 2));
        if (v > maxV) { maxV = v; maxJ = j; }
      }
      all.push({ freq: this.df * i, step: this.tstep * (maxJ + 0.5), sync: maxV });
    }
    if (!all.length) return [];
    const sorted = all.map((c) => c.sync).sort((a, b) => a - b);
    const norm = sorted[Math.floor((all.length * 4) / 10)];
    for (const c of all) c.sync /= norm;
    // Strongest first; remove near neighbours in frequency as each is taken.
    const live = all.slice().sort((a, b) => b.sync - a.sync);
    const taken: Cand[] = [];
    const gone = new Set<Cand>();
    for (const c of live) {
      if (taken.length >= NMAXCAND) break;
      if (gone.has(c)) continue;
      if (!(c.sync >= ASYNCMIN)) break;
      taken.push(c);
      for (const o of all) if (o.freq >= c.freq - this.az && o.freq <= c.freq + this.az) gone.add(o);
    }
    return taken;
  }

  private basebandFft() {
    this.bbR.fill(0); this.bbI.fill(0);
    this.bbR.set(this.dd);
    fftOf(this.ndfft1).forward(this.bbR, this.bbI);
  }

  private downsample(f0: number) {
    const { ndfft1, ndfft2 } = this;
    const DF = 12000 / ndfft1, BAUD = 12000 / this.sub.nsps, ndd = this.sub.ndd;
    const ft = f0 + 8.5 * BAUD, fb = f0 - 1.5 * BAUD;
    const i0 = Math.round(f0 / DF), it = Math.min(Math.round(ft / DF), ndfft1 / 2), ib = Math.max(0, Math.round(fb / DF));
    const range = it - ib + 1;
    const R = this.cdR, I = this.cdI;
    R.fill(0); I.fill(0);
    for (let k = 0; k < range; k++) { R[k] = this.bbR[ib + k]; I[k] = this.bbI[ib + k]; }
    for (let i = 0; i <= ndd; i++) {
      const v = 0.5 * (1 + Math.cos((i * Math.PI) / ndd));
      // head: reversed taper; tail: taper
      const h = ndd - i; R[h] *= v; I[h] *= v;
      const t = range - 1 - ndd + i; R[t] *= v; I[t] *= v;
    }
    // Rotate the first ndfft2 elements left by i0 - ib.
    const sh = i0 - ib;
    const tr = R.slice(0, ndfft2), ti = I.slice(0, ndfft2);
    for (let k = 0; k < ndfft2; k++) { R[k] = tr[(k + sh) % ndfft2]; I[k] = ti[(k + sh) % ndfft2]; }
    const subR = R.subarray(0, ndfft2), subI = I.subarray(0, ndfft2);
    fftOf(ndfft2).inverse(subR, subI);
    const f = 1 / Math.sqrt(ndfft1 * ndfft2);
    for (let k = 0; k < ndfft2; k++) { R[k] *= f; I[k] *= f; }
  }

  private syncjs8d(i0: number, delf: number): number {
    const nds = this.sub.ndownsps;
    const dphi = (TAU / (12000 / this.ndown)) * delf;
    let sync = 0;
    for (let c = 0; c < 3; c++) {
      for (let j = 0; j < 7; j++) {
        const off = 36 * c * nds + i0 + j * nds;
        if (off < 0 || off + nds > this.np2) continue;
        const cr = this.csyncR[c][j], ci = this.csyncI[c][j];
        let sr = 0, si = 0;
        for (let k = 0; k < nds; k++) {
          // conj(fa * csync) with fa = e^{i·dphi·k}
          const fr = delf ? Math.cos(dphi * k) : 1, fi = delf ? Math.sin(dphi * k) : 0;
          const ar = fr * cr[k] - fi * ci[k], ai = fr * ci[k] + fi * cr[k];
          const dr = this.cdR[off + k], di = this.cdI[off + k];
          sr += dr * ar + di * ai; si += di * ar - dr * ai;
        }
        sync += sr * sr + si * si;
      }
    }
    return sync;
  }

  private refsig(tones: number[], f0: number): { r: Float64Array; i: Float64Array } {
    const nsps = this.sub.nsps, n = NN * nsps;
    const r = new Float64Array(n), im = new Float64Array(n);
    const bfpi = (TAU * f0) / 12000;
    let phi = 0;
    for (let k = 0; k < NN; k++) {
      const dphi = bfpi + (TAU * tones[k]) / nsps;
      for (let s = 0; s < nsps; s++) { const q = k * nsps + s; r[q] = Math.cos(phi); im[q] = Math.sin(phi); phi = (phi + dphi) % TAU; }
    }
    return { r, i: im };
  }

  private subtract(ref: { r: Float64Array; i: Float64Array }, dt: number) {
    const nstart = Math.trunc(dt * 12000);
    const cs = nstart < 0 ? -nstart : 0, ds = nstart > 0 ? nstart : 0;
    const size = Math.min(ref.r.length - cs, this.nmax - ds);
    if (size <= 0) return;
    const R = new Float64Array(this.nmax), I = new Float64Array(this.nmax);
    for (let k = 0; k < size; k++) { const d = this.dd[ds + k]; R[k] = d * ref.r[cs + k]; I[k] = -d * ref.i[cs + k]; }
    const f = fftOf(this.nmax);
    f.forward(R, I);
    for (let k = 0; k < this.nmax; k++) {
      const a = R[k], b = I[k], c = this.filterR[k], d = this.filterI[k];
      R[k] = a * c - b * d; I[k] = a * d + b * c;
    }
    f.inverse(R, I);
    for (let k = 0; k < size; k++) this.dd[ds + k] -= 2 * (R[k] * ref.r[cs + k] - I[k] * ref.i[cs + k]);
  }

  private js8dec(lsub: boolean, c: { f1: number; xdt: number }): { type: number; frame: string; snr: number; nhard: number } | null {
    const sub = this.sub, nds = sub.ndownsps;
    const FS2 = 12000 / this.ndown, DT2 = 1 / FS2;
    const idx = Math.round(c.f1 / this.df);
    const xbase = 10 ** (0.1 * (this.savg[idx] - sub.basesub));
    this.downsample(c.f1);
    let i0 = Math.round((c.xdt + sub.astart) * FS2);
    let smax = 0, ibest = 0;
    for (let idt = i0 - this.nqsymbol; idt <= i0 + this.nqsymbol; idt++) { const sy = this.syncjs8d(idt, 0); if (sy > smax) { smax = sy; ibest = idt; } }
    const xdt2 = ibest * DT2;
    i0 = Math.round(xdt2 * FS2);
    smax = 0;
    let delfbest = 0;
    for (let ifr = -NFSRCH; ifr <= NFSRCH; ifr++) { const delf = ifr * 0.5, sy = this.syncjs8d(i0, delf); if (sy > smax) { smax = sy; delfbest = delf; } }
    {
      const dphi = -delfbest * (TAU / FS2);
      const wr = Math.cos(dphi), wi = Math.sin(dphi);
      let cr = 1, ci = 0;
      for (let k = 0; k < NP2G; k++) {
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        const a = this.cdR[k], b = this.cdI[k];
        this.cdR[k] = a * cr - b * ci; this.cdI[k] = a * ci + b * cr;
      }
    }
    c.xdt = xdt2;
    c.f1 += delfbest;
    const sync = this.syncjs8d(i0, 0);

    // Symbol powers: the 8 tone bins of each symbol (a DFT of the symbol's samples).
    const s2 = Array.from({ length: NROWS }, () => new Float64Array(NN));
    for (let k = 0; k < NN; k++) {
      const i1 = ibest + k * nds;
      if (i1 < 0 || i1 + nds > NP2G) continue;
      for (let row = 0; row < NROWS; row++) {
        let sr = 0, si = 0;
        for (let n = 0; n < nds; n++) {
          const ang = (-TAU * row * n) / nds;
          const co = Math.cos(ang), sn = Math.sin(ang);
          const a = this.cdR[i1 + n], b = this.cdI[i1 + n];
          sr += a * co - b * sn; si += a * sn + b * co;
        }
        s2[row][k] = Math.hypot(sr, si) / 1000;
      }
    }
    let nsync = 0;
    for (let cc = 0; cc < 3; cc++) {
      for (let col = 0; col < 7; col++) {
        const at = cc * 36 + col;
        let best = 0;
        for (let row = 1; row < NROWS; row++) if (s2[row][at] > s2[best][at]) best = row;
        if (this.costas[cc][col] === best) nsync++;
      }
    }
    if (nsync <= 6) return null;

    const llr0 = new Float64Array(3 * ND), llr1 = new Float64Array(3 * ND);
    const ps = new Float64Array(8);
    for (let j = 0; j < ND; j++) {
      const k = j < 29 ? 7 + j : 43 + (j - 29);
      for (let i = 0; i < 8; i++) ps[i] = s2[i][k];
      const fill = (out: Float64Array) => {
        out[3 * j] = Math.max(ps[4], ps[5], ps[6], ps[7]) - Math.max(ps[0], ps[1], ps[2], ps[3]);
        out[3 * j + 1] = Math.max(ps[2], ps[3], ps[6], ps[7]) - Math.max(ps[0], ps[1], ps[4], ps[5]);
        out[3 * j + 2] = Math.max(ps[1], ps[3], ps[5], ps[7]) - Math.max(ps[0], ps[2], ps[4], ps[6]);
      };
      fill(llr0);
      for (let i = 0; i < 8; i++) ps[i] = Math.log(ps[i] + 1e-32);
      fill(llr1);
    }
    const normalize = (l: Float64Array) => {
      let sum = 0, sq = 0;
      for (const v of l) { sum += v; sq += v * v; }
      const av = sum / l.length, av2 = sq / l.length, vr = av2 - av * av;
      const sig = Math.sqrt(vr > 0 ? vr : av2) || 1;
      for (let i = 0; i < l.length; i++) l[i] = (l[i] / sig) * 2.83;
    };
    normalize(llr0); normalize(llr1);

    const decoded = new Int8Array(K), cw = new Int8Array(N);
    for (let ipass = 1; ipass <= 4; ipass++) {
      if (ipass === 3) llr0.fill(0, 0, 24);
      else if (ipass === 4) llr0.fill(0, 24, 48);
      const llr = ipass === 2 ? llr1 : llr0;
      let nhard = bpdecode174(llr, decoded, cw);
      if (cw.every((x) => x === 0)) continue;
      if (nhard >= 0 && nhard < 60 && !(sync < 2 && nhard > 35) && !(ipass > 2 && nhard > 39) && !(ipass === 4 && nhard > 30)) {
        if (checkCrc12(decoded)) {
          const frame = extractMessage(decoded);
          const type = (decoded[72] << 2) | (decoded[73] << 1) | decoded[74];
          const tones = js8Encode(type, frame, this.costas);
          if (lsub) this.subtract(this.refsig(tones, c.f1), xdt2);
          let xsig = 0;
          for (let i = 0; i < NN; i++) xsig += s2[tones[i]][i] ** 2;
          const snr = Math.max(10 * Math.log10(Math.max(xsig / xbase - 1, 1.259e-10)) - 32, -60);
          return { type, frame, snr, nhard };
        }
      } else nhard = -1;
    }
    return null;
  }

  /**
   * Decode one cycle: `samples` at 12 kHz starting at the cycle's start (up to `samples` long; shorter is padded).
   * `nfa`–`nfb` is the audio range to search, `nfqso` the offset to try first.
   */
  decode(samples: Float32Array | Float64Array, opts: { nfa?: number; nfb?: number; nfqso?: number } = {}): Js8Decode[] {
    const nfa = opts.nfa ?? 200, nfb = opts.nfb ?? 3000, nfqso = opts.nfqso ?? 1500;
    this.dd.fill(0);
    // JS8Call hands the decoder 16-bit samples; scale ±1 floats to that range so its thresholds hold.
    const n = Math.min(samples.length, this.nmax);
    for (let i = 0; i < n; i++) this.dd[i] = samples[i] * 32767;
    const found = new Map<string, Js8Decode>();
    for (let ipass = 1; ipass <= 3; ipass++) {
      const cands = this.syncjs8(nfa, nfb);
      if (!cands.length) break;
      cands.sort((a, b) => {
        const da = Math.abs(a.freq - nfqso), db = Math.abs(b.freq - nfqso);
        if (da < 10 && db >= 10) return -1;
        if (db < 10 && da >= 10) return 1;
        return da - db || a.freq - b.freq;
      });
      this.basebandFft();
      const lsub = ipass < 3;
      let improved = false;
      for (const cand of cands) {
        const c = { f1: cand.freq, xdt: cand.step };
        const d = this.js8dec(lsub, c);
        if (!d) continue;
        const snr = Math.round(d.snr);
        const key = `${d.type}|${d.frame}`;
        const was = found.get(key);
        if (!was || was.snr < snr) {
          improved = true;
          found.set(key, { frame: d.frame, type: d.type, snr, dt: c.xdt - this.sub.astart, freq: c.f1, quality: 1 - d.nhard / 60, submode: this.sub.id });
        }
      }
      if (!improved) break;
    }
    return [...found.values()];
  }
}
