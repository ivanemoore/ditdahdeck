// A mixed-radix complex FFT for any size (radix 4, 2, 3, 5 butterflies and a generic one for other primes),
// after Mark Borgerding's kiss_fft. JS8 uses sizes like 3840, 3200 and 192000 that aren't powers of two.
// Forward: X[k] = sum x[n] e^(-2πi nk/N). Inverse is unnormalised (as FFTW's backward transform).

export class FFT {
  readonly n: number;
  private factors: number[] = [];
  private twr: Float64Array;
  private twi: Float64Array;
  private twiInv: Float64Array;
  private outR: Float64Array;
  private outI: Float64Array;
  private scratchR = new Float64Array(64);
  private scratchI = new Float64Array(64);

  constructor(n: number) {
    this.n = n;
    this.twr = new Float64Array(n); this.twi = new Float64Array(n); this.twiInv = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const ph = (-2 * Math.PI * i) / n;
      this.twr[i] = Math.cos(ph); this.twi[i] = Math.sin(ph); this.twiInv[i] = -Math.sin(ph);
    }
    // Factor: 4s first, then 2, 3, 5, then anything left over.
    let m = n, p = 4;
    const floorSqrt = Math.floor(Math.sqrt(n));
    do {
      while (m % p) {
        if (p === 4) p = 2; else if (p === 2) p = 3; else p += 2;
        if (p > floorSqrt) p = m;
      }
      m /= p;
      this.factors.push(p, m);
    } while (m > 1);
    const maxP = Math.max(...this.factors.filter((_, i) => i % 2 === 0));
    if (maxP > 64) { this.scratchR = new Float64Array(maxP); this.scratchI = new Float64Array(maxP); }
    this.outR = new Float64Array(n); this.outI = new Float64Array(n);
  }

  /** In place. */
  forward(re: Float64Array | Float32Array, im: Float64Array | Float32Array) { this.run(re, im, false); }
  /** In place, unnormalised. */
  inverse(re: Float64Array | Float32Array, im: Float64Array | Float32Array) { this.run(re, im, true); }

  private run(re: Float64Array | Float32Array, im: Float64Array | Float32Array, inv: boolean) {
    this.work(this.outR, this.outI, 0, re, im, 0, 1, 0, inv);
    re.set(this.outR); im.set(this.outI);
  }

  private work(oR: Float64Array, oI: Float64Array, o0: number, fR: ArrayLike<number>, fI: ArrayLike<number>, f0: number, fstride: number, fi: number, inv: boolean) {
    const p = this.factors[fi], m = this.factors[fi + 1];
    const end = o0 + p * m;
    if (m === 1) {
      for (let o = o0, f = f0; o < end; o++, f += fstride) { oR[o] = fR[f]; oI[o] = fI[f]; }
    } else {
      for (let o = o0, f = f0; o < end; o += m, f += fstride) this.work(oR, oI, o, fR, fI, f, fstride * p, fi + 2, inv);
    }
    switch (p) {
      case 2: this.bfly2(oR, oI, o0, fstride, m, inv); break;
      case 4: this.bfly4(oR, oI, o0, fstride, m, inv); break;
      case 3: this.bfly3(oR, oI, o0, fstride, m, inv); break;
      case 5: this.bfly5(oR, oI, o0, fstride, m, inv); break;
      default: this.bflyGen(oR, oI, o0, fstride, m, p, inv);
    }
  }

  private bfly2(R: Float64Array, I: Float64Array, o: number, fs: number, m: number, inv: boolean) {
    const tr = this.twr, ti = inv ? this.twiInv : this.twi;
    for (let k = 0; k < m; k++) {
      const a = o + k, b = a + m, t = k * fs;
      const xr = R[b] * tr[t] - I[b] * ti[t], xi = R[b] * ti[t] + I[b] * tr[t];
      R[b] = R[a] - xr; I[b] = I[a] - xi; R[a] += xr; I[a] += xi;
    }
  }

  private bfly4(R: Float64Array, I: Float64Array, o: number, fs: number, m: number, inv: boolean) {
    const tr = this.twr, ti = inv ? this.twiInv : this.twi;
    for (let k = 0; k < m; k++) {
      const a0 = o + k, a1 = a0 + m, a2 = a1 + m, a3 = a2 + m;
      const t1 = k * fs, t2 = 2 * k * fs, t3 = 3 * k * fs;
      const s0r = R[a1] * tr[t1] - I[a1] * ti[t1], s0i = R[a1] * ti[t1] + I[a1] * tr[t1];
      const s1r = R[a2] * tr[t2] - I[a2] * ti[t2], s1i = R[a2] * ti[t2] + I[a2] * tr[t2];
      const s2r = R[a3] * tr[t3] - I[a3] * ti[t3], s2i = R[a3] * ti[t3] + I[a3] * tr[t3];
      const s5r = R[a0] - s1r, s5i = I[a0] - s1i;
      const f0r = R[a0] + s1r, f0i = I[a0] + s1i;
      const s3r = s0r + s2r, s3i = s0i + s2i;
      const s4r = s0r - s2r, s4i = s0i - s2i;
      R[a2] = f0r - s3r; I[a2] = f0i - s3i;
      R[a0] = f0r + s3r; I[a0] = f0i + s3i;
      if (inv) { R[a1] = s5r - s4i; I[a1] = s5i + s4r; R[a3] = s5r + s4i; I[a3] = s5i - s4r; }
      else { R[a1] = s5r + s4i; I[a1] = s5i - s4r; R[a3] = s5r - s4i; I[a3] = s5i + s4r; }
    }
  }

  private bfly3(R: Float64Array, I: Float64Array, o: number, fs: number, m: number, inv: boolean) {
    const tr = this.twr, ti = inv ? this.twiInv : this.twi;
    const epi = ti[fs * m]; // sin(∓2π/3)
    for (let k = 0; k < m; k++) {
      const a0 = o + k, a1 = a0 + m, a2 = a1 + m, t1 = k * fs, t2 = 2 * k * fs;
      const s1r = R[a1] * tr[t1] - I[a1] * ti[t1], s1i = R[a1] * ti[t1] + I[a1] * tr[t1];
      const s2r = R[a2] * tr[t2] - I[a2] * ti[t2], s2i = R[a2] * ti[t2] + I[a2] * tr[t2];
      const s3r = s1r + s2r, s3i = s1i + s2i;
      const s0r = s1r - s2r, s0i = s1i - s2i;
      const mr = R[a0] - s3r * 0.5, mi = I[a0] - s3i * 0.5;
      const xr = s0r * epi, xi = s0i * epi;
      R[a0] += s3r; I[a0] += s3i;
      R[a2] = mr + xi; I[a2] = mi - xr;
      R[a1] = mr - xi; I[a1] = mi + xr;
    }
  }

  private bfly5(R: Float64Array, I: Float64Array, o: number, fs: number, m: number, inv: boolean) {
    const tr = this.twr, ti = inv ? this.twiInv : this.twi;
    const yar = tr[fs * m], yai = ti[fs * m], ybr = tr[2 * fs * m], ybi = ti[2 * fs * m];
    for (let u = 0; u < m; u++) {
      const a0 = o + u, a1 = a0 + m, a2 = a1 + m, a3 = a2 + m, a4 = a3 + m;
      const z0r = R[a0], z0i = I[a0];
      const t1 = u * fs, t2 = 2 * u * fs, t3 = 3 * u * fs, t4 = 4 * u * fs;
      const s1r = R[a1] * tr[t1] - I[a1] * ti[t1], s1i = R[a1] * ti[t1] + I[a1] * tr[t1];
      const s2r = R[a2] * tr[t2] - I[a2] * ti[t2], s2i = R[a2] * ti[t2] + I[a2] * tr[t2];
      const s3r = R[a3] * tr[t3] - I[a3] * ti[t3], s3i = R[a3] * ti[t3] + I[a3] * tr[t3];
      const s4r = R[a4] * tr[t4] - I[a4] * ti[t4], s4i = R[a4] * ti[t4] + I[a4] * tr[t4];
      const s7r = s1r + s4r, s7i = s1i + s4i, s10r = s1r - s4r, s10i = s1i - s4i;
      const s8r = s2r + s3r, s8i = s2i + s3i, s9r = s2r - s3r, s9i = s2i - s3i;
      R[a0] = z0r + s7r + s8r; I[a0] = z0i + s7i + s8i;
      const s5r = z0r + s7r * yar + s8r * ybr, s5i = z0i + s7i * yar + s8i * ybr;
      const s6r = s10i * yai + s9i * ybi, s6i = -(s10r * yai) - s9r * ybi;
      R[a1] = s5r - s6r; I[a1] = s5i - s6i; R[a4] = s5r + s6r; I[a4] = s5i + s6i;
      const s11r = z0r + s7r * ybr + s8r * yar, s11i = z0i + s7i * ybr + s8i * yar;
      const s12r = -(s10i * ybi) + s9i * yai, s12i = s10r * ybi - s9r * yai;
      R[a2] = s11r + s12r; I[a2] = s11i + s12i; R[a3] = s11r - s12r; I[a3] = s11i - s12i;
    }
  }

  private bflyGen(R: Float64Array, I: Float64Array, o: number, fs: number, m: number, p: number, inv: boolean) {
    const tr = this.twr, ti = inv ? this.twiInv : this.twi, N = this.n;
    const sR = this.scratchR, sI = this.scratchI;
    for (let u = 0; u < m; u++) {
      for (let q1 = 0, k = u; q1 < p; q1++, k += m) { sR[q1] = R[o + k]; sI[q1] = I[o + k]; }
      for (let q1 = 0, k = u; q1 < p; q1++, k += m) {
        let twidx = 0;
        let ar = sR[0], ai = sI[0];
        for (let q = 1; q < p; q++) {
          twidx += fs * k;
          if (twidx >= N) twidx -= N * Math.floor(twidx / N);
          ar += sR[q] * tr[twidx] - sI[q] * ti[twidx];
          ai += sR[q] * ti[twidx] + sI[q] * tr[twidx];
        }
        R[o + k] = ar; I[o + k] = ai;
      }
    }
  }
}

const cache = new Map<number, FFT>();
/** A cached FFT of size n. */
export function fftOf(n: number): FFT {
  let f = cache.get(n);
  if (!f) { f = new FFT(n); cache.set(n, f); }
  return f;
}
