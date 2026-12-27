// Feld Hell: on/off keyed pixels, 17.5 columns per second, 14 pixels per column scanned bottom to top
// (245 pixels/s, 2.5 characters/s). Receivers just paint what they hear, so there's no decoding: the
// operator reads the picture. Each character is 7 columns: a 5×7 font, doubled in height, plus 2 blank.
export const HELL_COL_RATE = 17.5;
export const HELL_ROWS = 14;
export const HELL_PIX_RATE = HELL_COL_RATE * HELL_ROWS; // 245

// 5×7 font, rows top→bottom, 5 bits each (bit 4 = left column).
const F: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], '?': [14, 17, 1, 2, 4, 0, 4], '/': [0, 1, 2, 4, 8, 16, 0],
  '-': [0, 0, 0, 31, 0, 0, 0], '=': [0, 0, 31, 0, 31, 0, 0], '!': [4, 4, 4, 4, 4, 0, 4], ':': [0, 12, 12, 0, 12, 12, 0],
  '+': [0, 4, 4, 31, 4, 4, 0], "'": [4, 4, 8, 0, 0, 0, 0], '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '@': [14, 17, 23, 21, 23, 16, 14], '#': [10, 10, 31, 10, 31, 10, 10], ' ': [0, 0, 0, 0, 0, 0, 0],
};

/** A character as 7 columns of 14 pixels; bit r of a column = pixel r counted from the bottom. */
export function hellColumns(ch: string): number[] {
  const rows = F[ch.toUpperCase()] ?? F['?'];
  const cols: number[] = [];
  for (let c = 0; c < 5; c++) {
    let col = 0;
    for (let r = 0; r < 7; r++) {
      if (rows[r] & (1 << (4 - c))) {
        const fromBottom = (6 - r) * 2; // each font row is 2 pixels tall
        col |= 3 << fromBottom;
      }
    }
    cols.push(col);
  }
  cols.push(0, 0);
  return cols;
}

/** Feld Hell audio: each lit pixel is a tone burst with soft edges (keeps the signal narrow). */
export function encodeHell(text: string, audioHz: number, sampleRate: number, amp = 0.8): Float32Array {
  const cols = [0, 0, ...[...` ${text} `].flatMap(hellColumns), 0, 0];
  const pix: number[] = [];
  for (const c of cols) for (let r = 0; r < HELL_ROWS; r++) pix.push((c >> r) & 1);
  const spp = sampleRate / HELL_PIX_RATE;
  const out = new Float32Array(Math.ceil(pix.length * spp) + 1);
  const w = (2 * Math.PI * audioHz) / sampleRate;
  // smooth the on/off envelope with a raised-cosine edge about a third of a pixel long
  const edge = Math.max(1, Math.round(spp / 3));
  let env = 0;
  for (let k = 0; k < out.length; k++) {
    const target = pix[Math.min(pix.length - 1, Math.floor(k / spp))] ? 1 : 0;
    env += (target - env) / edge;
    out[k] = amp * env * Math.sin(w * k);
  }
  return out;
}

/** Feld Hell receiver: the tone's level, `sub` values per pixel (2 = a smoother picture), handed over a column at a time. */
export class HellDecoder {
  onColumn: ((col: Float32Array) => void) | null = null;
  freq: number;
  afc = false;
  quality = 0;
  private c = 1; private s = 0; private rc = 1; private rs = 0;
  private i1 = 0; private q1 = 0; private i2 = 0; private q2 = 0;
  private a: number;
  private acc = 0; private nAcc = 0; private t = 0;
  private col: Float32Array;
  private row = 0;
  private peak = 1e-6;
  private warm = 0;
  private noise = 1e-9;
  constructor(freq: number, private rate: number, private sub = 1) {
    this.freq = freq;
    this.col = new Float32Array(HELL_ROWS * sub);
    this.a = 1 - Math.exp((-2 * Math.PI * 150) / rate); // ~150 Hz low-pass on I and Q (two poles)
    this.tune();
  }
  setFreq(hz: number) { this.freq = hz; this.tune(); }
  private tune() { const w = (2 * Math.PI * this.freq) / this.rate; this.rc = Math.cos(w); this.rs = Math.sin(w); }
  process(x: Float32Array) {
    const spp = this.rate / (HELL_PIX_RATE * this.sub), a = this.a, n = HELL_ROWS * this.sub;
    for (let k = 0; k < x.length; k++) {
      const c = this.c * this.rc - this.s * this.rs; this.s = this.s * this.rc + this.c * this.rs; this.c = c;
      this.i1 += (x[k] * this.c - this.i1) * a; this.q1 += (-x[k] * this.s - this.q1) * a;
      this.i2 += (this.i1 - this.i2) * a; this.q2 += (this.q1 - this.q2) * a;
      this.acc += Math.hypot(this.i2, this.q2); this.nAcc++;
      this.t += 1;
      if (this.t >= spp) {
        this.t -= spp;
        const v = this.acc / this.nAcc; this.acc = 0; this.nAcc = 0;
        // Track the noise floor and the signal peak, so an empty band stays dark instead of turning to snow. For the
        // first second the floor follows quickly (it starts from nothing).
        if (this.warm < HELL_PIX_RATE * this.sub) { this.warm++; this.noise += (Math.min(v, Math.max(this.noise * 3, 1e-6)) - this.noise) * 0.05; this.peak = Math.max(this.peak, this.noise * 6); }
        this.noise += (Math.min(v, Math.max(this.noise * 3, 1e-6)) - this.noise) * (v < this.noise ? 0.01 : 0.002);
        this.peak = Math.max(v, this.peak * 0.9998, this.noise * 6);
        // Noise stays white (paper) / black: only what's well above the noise floor shows, with a soft S-curve so
        // letters come out solid and the speckle around them fades (fldigi's picture is clean the same way).
        const lo = this.noise * 2.5;
        const x = Math.max(0, Math.min(1, (v - lo) / Math.max(1e-12, this.peak - lo)));
        this.col[this.row++] = x * x * (3 - 2 * x);
        if (this.row === n) {
          this.row = 0;
          const g = 1 / Math.hypot(this.c, this.s); this.c *= g; this.s *= g;
          let mx = 0; for (const p of this.col) mx = Math.max(mx, p);
          this.quality = this.quality * 0.9 + mx * 0.1;
          this.onColumn?.(this.col.slice());
        }
      }
    }
  }
}
