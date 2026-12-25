// A spectrum analyser that works like Web Audio's AnalyserNode (same dB scale, Blackman window and smoothing), fed
// with samples directly. Used with native radio audio on Android, where there's no Web Audio graph.

export interface AnalyserLike {
  readonly fftSize: number;
  readonly frequencyBinCount: number;
  smoothingTimeConstant: number;
  getFloatFrequencyData(out: Float32Array): void;
  disconnect(): void;
}

export class JsAnalyser implements AnalyserLike {
  readonly frequencyBinCount: number;
  private ring: Float32Array;
  private pos = 0;
  private fresh = false;
  private win: Float32Array;
  private re: Float32Array;
  private im: Float32Array;
  private smooth: Float32Array;
  private db: Float32Array;
  private rev: Uint32Array;
  private cos: Float32Array;
  private sin: Float32Array;
  onDisconnect: (() => void) | null = null;

  constructor(readonly fftSize: number, public smoothingTimeConstant = 0.8) {
    const n = fftSize;
    if (n & (n - 1)) throw new Error('fftSize must be a power of two');
    this.frequencyBinCount = n / 2;
    this.ring = new Float32Array(n);
    this.re = new Float32Array(n); this.im = new Float32Array(n);
    this.smooth = new Float32Array(n / 2);
    this.db = new Float32Array(n / 2).fill(-Infinity);
    // Blackman window, as Web Audio uses (alpha 0.16).
    this.win = new Float32Array(n);
    const a = 0.16, a0 = (1 - a) / 2, a1 = 0.5, a2 = a / 2;
    for (let i = 0; i < n; i++) this.win[i] = a0 - a1 * Math.cos((2 * Math.PI * i) / n) + a2 * Math.cos((4 * Math.PI * i) / n);
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); this.rev[i] = r; }
    this.cos = new Float32Array(n / 2); this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos((2 * Math.PI * i) / n); this.sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  }

  /** New samples from the radio. */
  push(d: Float32Array) {
    const n = this.fftSize;
    for (let i = 0; i < d.length; i++) { this.ring[this.pos] = d[i]; this.pos = (this.pos + 1) % n; }
    if (d.length) this.fresh = true;
  }

  getFloatFrequencyData(out: Float32Array) {
    if (this.fresh) { this.compute(); this.fresh = false; }
    out.set(out.length >= this.db.length ? this.db : this.db.subarray(0, out.length));
  }

  disconnect() { this.onDisconnect?.(); this.onDisconnect = null; }

  private compute() {
    const n = this.fftSize, re = this.re, im = this.im;
    // Oldest sample first, windowed, in bit-reversed order.
    for (let i = 0; i < n; i++) { const j = this.rev[i]; re[j] = this.ring[(this.pos + i) % n] * this.win[i]; im[j] = 0; }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let k = 0; k < half; k++) {
          const c = this.cos[k * step], si = this.sin[k * step];
          const a = s + k, b = a + half;
          const tr = re[b] * c - im[b] * si, ti = re[b] * si + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
    const k = Math.max(0, Math.min(1, this.smoothingTimeConstant));
    for (let i = 0; i < n / 2; i++) {
      const mag = Math.hypot(re[i], im[i]) / n;
      const v = k * this.smooth[i] + (1 - k) * mag;
      this.smooth[i] = Number.isFinite(v) ? v : 0;
      this.db[i] = this.smooth[i] > 0 ? 20 * Math.log10(this.smooth[i]) : -Infinity;
    }
  }
}
