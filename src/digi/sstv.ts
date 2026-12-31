// SSTV receive: VIS header detection, then Robot 36/72, Martin 1/2, Scottie 1/2 and PD 90/120 pictures.
// The audio is mixed down around 1700 Hz, low-passed and decimated to about 12 kHz, and turned into an instantaneous
// frequency (1500 Hz black … 2300 Hz white, 1200 Hz sync). Every line's sync pulse is found and a straight line is
// fitted through them (Theil–Sen), so a sound card a little off 48 kHz still gives a straight picture; the picture is
// redrawn with the final fit when it ends. Timings: the Dayton paper (JL Barber N7CXI) and slowrx.

export type SstvColour = 'gbr' | 'r36' | 'r72' | 'pd';
export interface SstvMode {
  name: string; vis: number; w: number; h: number;
  /** One line (PD: one period, two lines), ms. */ lineMs: number;
  /** Where the sync pulse starts in a line, and how long it is, ms. */ syncAt: number; syncMs: number;
  /** Channel scans: start (ms from the line start) and length. */ ch: { at: number; len: number }[];
  colour: SstvColour;
  /** Picture lines per period (PD sends two). */ per: number;
  /** ms from the end of the VIS to the first line start (Scottie sends a sync first). */ lead: number;
}

const martin = (name: string, vis: number, scan: number): SstvMode => {
  const g = 4.862 + 0.572, b = g + scan + 0.572, r = b + scan + 0.572;
  return { name, vis, w: 320, h: 256, lineMs: 4.862 + 4 * 0.572 + 3 * scan, syncAt: 0, syncMs: 4.862, ch: [{ at: g, len: scan }, { at: b, len: scan }, { at: r, len: scan }], colour: 'gbr', per: 1, lead: 0 };
};
const scottie = (name: string, vis: number, scan: number): SstvMode => {
  const g = 1.5, b = g + scan + 1.5, sync = b + scan, r = sync + 9 + 1.5;
  return { name, vis, w: 320, h: 256, lineMs: r + scan, syncAt: sync, syncMs: 9, ch: [{ at: g, len: scan }, { at: b, len: scan }, { at: r, len: scan }], colour: 'gbr', per: 1, lead: 9 };
};
const pd = (name: string, vis: number, w: number, h: number, px: number): SstvMode => {
  const s = px * w, y0 = 20 + 2.08;
  return { name, vis, w, h, lineMs: y0 + 4 * s, syncAt: 0, syncMs: 20, ch: [{ at: y0, len: s }, { at: y0 + s, len: s }, { at: y0 + 2 * s, len: s }, { at: y0 + 3 * s, len: s }], colour: 'pd', per: 2, lead: 0 };
};

export const SSTV_MODES: SstvMode[] = [
  { name: 'Robot 36', vis: 8, w: 320, h: 240, lineMs: 150, syncAt: 0, syncMs: 9, ch: [{ at: 12, len: 88 }, { at: 106, len: 44 }, { at: 100, len: 4.5 }], colour: 'r36', per: 1, lead: 0 },
  { name: 'Robot 72', vis: 12, w: 320, h: 240, lineMs: 300, syncAt: 0, syncMs: 9, ch: [{ at: 12, len: 138 }, { at: 156, len: 69 }, { at: 231, len: 69 }], colour: 'r72', per: 1, lead: 0 },
  martin('Martin 1', 44, 146.432),
  martin('Martin 2', 40, 73.216),
  scottie('Scottie 1', 60, 138.24),
  scottie('Scottie 2', 56, 88.064),
  pd('PD 90', 99, 320, 256, 0.532),
  pd('PD 120', 95, 640, 496, 0.19),
];
export const sstvMode = (name: string) => SSTV_MODES.find((m) => m.name === name);
export const sstvByVis = (vis: number) => SSTV_MODES.find((m) => m.vis === vis);
/** Seconds a picture takes. */
export const sstvSeconds = (m: SstvMode) => (m.lead + (m.h / m.per) * m.lineMs) / 1000;

/** 1500–2300 Hz to 0–255. */
const lum = (f: number) => (f <= 1500 ? 0 : f >= 2300 ? 255 : ((f - 1500) * 255) / 800);
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
/** JPEG (full-range) YCbCr to RGB, what MMSSTV and slowrx use. */
function yuv(out: Uint8ClampedArray, o: number, y: number, cb: number, cr: number) {
  out[o] = clamp(y + 1.402 * (cr - 128));
  out[o + 1] = clamp(y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128));
  out[o + 2] = clamp(y + 1.772 * (cb - 128));
  out[o + 3] = 255;
}

/** A median that doesn't mind NaN-free unsorted input. */
function median(a: number[]) { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; }

const LO = 1700; // mixer centre

export interface SstvPicture { mode: SstvMode; w: number; h: number; rgba: Uint8ClampedArray; rows: number; startedAt: number }

export class SstvDecoder {
  readonly rate: number; readonly fs: number;
  private k: number; private taps: Float32Array; private ph = 0; private dph: number;
  private zi: Float32Array; private zq: Float32Array; private zn = 0; private skip = 0;
  private pi = 1; private pq = 0;
  /** Frequency history (Hz), absolute sample index `base` at buf[0]. */
  private buf = new Float32Array(1 << 15); private bi = new Float32Array(1 << 15); private bq = new Float32Array(1 << 15); private base = 0; private len = 0;
  /** How far off frequency the sender is (Hz, from the VIS leader). */
  off = 0;
  private nextVis = 0; private visAt = -1;
  /** Receiving: */
  mode: SstvMode | null = null; pic: SstvPicture | null = null;
  private t0 = 0; private nextPeriod = 0; private synced = -1; private syncs: [number, number][] = []; private fitA = 0; private fitB = 0; private fitN = 0;
  private chroma: Float32Array[] = []; private lumaRows: Float32Array[] = [];
  /** Only these modes are decoded (all if empty). */
  allow: string[] = [];
  onStart: ((p: SstvPicture) => void) | null = null;
  onRows: ((p: SstvPicture, from: number, to: number) => void) | null = null;
  onDone: ((p: SstvPicture, complete: boolean) => void) | null = null;
  onUnknown: ((vis: number) => void) | null = null;

  constructor(rate: number) {
    this.rate = rate;
    this.k = Math.max(1, Math.round(rate / 12000));
    this.fs = rate / this.k;
    const n = 16 * this.k * 2 + 1, fc = 1000 / rate;
    this.taps = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = i - (n - 1) / 2;
      const s = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x);
      const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (n - 1));
      this.taps[i] = s * w; sum += s * w;
    }
    for (let i = 0; i < n; i++) this.taps[i] /= sum;
    this.zi = new Float32Array(n * 2); this.zq = new Float32Array(n * 2);
    this.dph = (2 * Math.PI * LO) / rate;
  }

  /** Feed audio (any scale). */
  process(x: Float32Array) {
    const n = this.taps.length, t = this.taps;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      // Mixer to baseband; a doubled delay line so the FIR reads one straight slice.
      const c = Math.cos(this.ph), s = Math.sin(this.ph);
      this.ph += this.dph; if (this.ph > 2 * Math.PI) this.ph -= 2 * Math.PI;
      this.zi[this.zn] = this.zi[this.zn + n] = v * c;
      this.zq[this.zn] = this.zq[this.zn + n] = -v * s;
      this.zn = (this.zn + 1) % n;
      if (++this.skip < this.k) continue;
      this.skip = 0;
      let I = 0, Q = 0;
      for (let j = 0, p = this.zn; j < n; j++, p++) { I += t[j] * this.zi[p]; Q += t[j] * this.zq[p]; }
      // Instantaneous frequency from the phase step.
      const re = I * this.pi + Q * this.pq, im = Q * this.pi - I * this.pq;
      this.pi = I; this.pq = Q;
      let f = LO + (Math.atan2(im, re) * this.fs) / (2 * Math.PI);
      if (!(f > 900 && f < 2500)) f = f > 2500 ? 2500 : 900;
      this.push(f, I, Q);
      if ((this.len & 511) === 0) this.step();
    }
    this.step();
  }

  private push(f: number, i: number, q: number) {
    if (this.len === this.buf.length) {
      if (!this.mode && this.len > this.fs * 2) { this.trim(); } else {
        const grow = (a: Float32Array) => { const nb = new Float32Array(a.length * 2); nb.set(a); return nb; };
        this.buf = grow(this.buf); this.bi = grow(this.bi); this.bq = grow(this.bq);
      }
    }
    this.bi[this.len] = i; this.bq[this.len] = q; this.buf[this.len++] = f;
  }
  /** Keep the last 1.2 s while waiting for a picture. */
  private trim() {
    const keep = Math.round(this.fs * 1.2);
    if (this.len <= keep) return;
    const drop = this.len - keep;
    if (!this.mode && this.buf.length > 1 << 17) {
      // A picture made the buffers big (tens of MB): give that back while waiting for the next one.
      const small = (a: Float32Array) => { const n = new Float32Array(1 << 15); n.set(a.subarray(drop, this.len)); return n; };
      this.buf = small(this.buf); this.bi = small(this.bi); this.bq = small(this.bq);
    } else { this.buf.copyWithin(0, drop, this.len); this.bi.copyWithin(0, drop, this.len); this.bq.copyWithin(0, drop, this.len); }
    this.base += drop; this.len = keep;
  }
  private get end() { return this.base + this.len; }
  /** Samples held (for tests: the buffers shrink back after a picture). */
  get held() { return this.buf.length; }
  /** Mean frequency over absolute samples [a, b). */
  private avg(a: number, b: number) {
    let i = Math.floor(a) - this.base, j = Math.ceil(b) - this.base;
    if (j <= i) j = i + 1;
    i = Math.max(0, i); j = Math.min(this.len, j);
    let s = 0; for (let k = i; k < j; k++) s += this.buf[k];
    return j > i ? s / (j - i) : 1500;
  }

  /** How much of the signal in absolute samples [a, b) is a tone at f Hz (0–1), in 5 ms pieces added up, so the
   *  header is read by tone energy rather than the frequency meter: it still works well below where FM gives up. */
  private tone(a: number, b: number, f: number) {
    const c = Math.max(8, Math.round(this.fs / 200)), w = (2 * Math.PI * (f + this.off - LO)) / this.fs;
    let i = Math.max(0, Math.floor(a) - this.base); const j = Math.min(this.len, Math.ceil(b) - this.base);
    let coh = 0, pow = 0;
    for (; i + c <= j; i += c) {
      let re = 0, im = 0, p = 0;
      for (let k = i; k < i + c; k++) {
        const I = this.bi[k], Q = this.bq[k], ph = -w * (k + this.base), cs = Math.cos(ph), sn = Math.sin(ph);
        re += I * cs - Q * sn; im += I * sn + Q * cs; p += I * I + Q * Q;
      }
      coh += (re * re + im * im) / c; pow += p;
    }
    return pow > 0 ? coh / pow : 0;
  }
  /** Is there a VIS header ending at t? Returns its code. */
  private visAtT(t: number): number | null {
    const ms = this.fs / 1000, sp = (from: number, to: number) => [t - from * ms + 3 * ms, t - to * ms - 3 * ms] as const;
    const is = (from: number, to: number, f: number, others: number[]) => {
      const [a, b] = sp(from, to), r = this.tone(a, b, f);
      return r > 0.3 && others.every((o) => this.tone(a, b, o) < r * 0.6);
    };
    if (!is(30, 0, 1200, [1500, 1900]) || !is(300, 270, 1200, [1500, 1900]) || !is(380, 310, 1900, [1200, 1500])) return null;
    let code = 0, ones = 0;
    for (let b = 0; b < 8; b++) {
      const [x, y] = sp(270 - b * 30, 240 - b * 30), r1 = this.tone(x, y, 1100), r0 = this.tone(x, y, 1300);
      if (Math.max(r1, r0) < 0.25) return null;
      if (r1 > r0) { ones++; if (b < 7) code |= 1 << b; }
    }
    return ones % 2 ? null : code;
  }
  private step() {
    // Each pass may move to the next state (header found → lined up → receiving → done → listening again).
    for (let guard = 0; guard < 4; guard++) {
      const before = `${!!this.mode}${this.visAt}${this.nextVis}`;
      this.step1();
      if (`${!!this.mode}${this.visAt}${this.nextVis}` === before) return;
    }
  }
  private step1() {
    if (this.mode) { this.rxStep(); return; }
    const ms = this.fs / 1000;
    if (this.visAt >= 0) { if (this.end >= this.visAt + 20 * ms) this.refineVis(); return; }
    if (this.nextVis < this.base + 450 * ms) this.nextVis = this.base + 450 * ms;
    while (this.nextVis <= this.end) {
      const t = this.nextVis; this.nextVis += 5 * ms;
      if (this.visAtT(t) === null) continue;
      this.visAt = t; return;
    }
    if (this.len > this.fs * 2) this.trim();
  }
  /** Line the whole header up to the sample (by tone energy), and read the sender's frequency offset off the leader. */
  private refineVis() {
    const ms = this.fs / 1000, t0 = this.visAt; this.visAt = -1;
    const code = this.visAtT(t0);
    if (code === null) { this.nextVis = t0 + 5 * ms; return; }
    const ideal: [number, number, number][] = [[340, 300, 1900], [300, 270, 1200], [30, 0, 1200]];
    for (let b = 0; b < 8; b++) { const one = b < 7 ? (code >> b) & 1 : this.parity(code) ? 1 : 0; ideal.push([270 - b * 30, 240 - b * 30, one ? 1100 : 1300]); }
    let best = t0, bestE = -1;
    for (let t = Math.floor(t0 - 6 * ms); t <= Math.ceil(t0 + 15 * ms); t += 2) {
      let e = 0;
      for (const [from, to, f] of ideal) e += this.tone(t - from * ms, t - to * ms, f);
      if (e > bestE) { bestE = e; best = t; }
    }
    const lead = this.avg(best - 390 * ms, best - 310 * ms) - 1900;
    if (Math.abs(lead) < 80) this.off = lead;
    const m = sstvByVis(code);
    if (!m || (this.allow.length && !this.allow.includes(m.name))) { this.onUnknown?.(code); this.nextVis = best + 400 * ms; return; }
    this.begin(m, best);
  }
  private parity(code: number) { let n = 0; for (let b = 0; b < 7; b++) n += (code >> b) & 1; return n % 2 === 1; }

  private begin(m: SstvMode, t0: number) {
    this.mode = m; this.t0 = t0 + (m.lead * this.fs) / 1000; this.nextPeriod = 0; this.synced = -1; this.syncs = []; this.fitN = 0;
    this.pic = { mode: m, w: m.w, h: m.h, rgba: new Uint8ClampedArray(m.w * m.h * 4), rows: 0, startedAt: Date.now() };
    this.chroma = []; this.lumaRows = [];
    this.onStart?.(this.pic);
    this.rxStep();
  }
  /** Stop receiving; what has arrived is kept. */
  stop() {
    if (!this.mode || !this.pic) return;
    this.finish(false);
  }
  /** Forget everything (e.g. the band changed). */
  reset() { this.mode = null; this.pic = null; this.visAt = -1; this.len = 0; this.base = 0; this.nextVis = 0; }

  private periods() { return this.mode!.h / this.mode!.per; }
  private nominalB() { return (this.mode!.lineMs * this.fs) / 1000; }
  /** Where period n starts (absolute samples). */
  private lineStart(n: number) {
    const m = this.mode!, ms = this.fs / 1000;
    if (this.fitN >= 6) return this.fitA + this.fitB * n - m.syncAt * ms;
    const off = this.syncs.length ? median(this.syncs.map(([i, s]) => s - (this.t0 + i * this.nominalB() + m.syncAt * ms))) : 0;
    return this.t0 + n * this.nominalB() + off;
  }
  private findSync(n: number) {
    const m = this.mode!, ms = this.fs / 1000;
    const L = Math.round(m.syncMs * ms), pred = this.lineStart(n) + m.syncAt * ms;
    const win = Math.round((this.fitN >= 6 ? 4 : 12) * ms);
    const a = Math.round(pred) - win - L, b = Math.round(pred) + win + 2 * L;
    if (b > this.end) return false;
    // A matched filter for the 1200 Hz pulse: how much of the energy in the window is one steady 1200 Hz tone.
    const N = b - a, yr = new Float64Array(N + 1), yi = new Float64Array(N + 1), pw = new Float64Array(N + 1);
    const w = (2 * Math.PI * (1200 + this.off - LO)) / this.fs;
    for (let i = a; i < b; i++) {
      const j = i - this.base, k = i - a;
      const I = j >= 0 ? this.bi[j] : 0, Q = j >= 0 ? this.bq[j] : 0, c = Math.cos(-w * i), sn = Math.sin(-w * i);
      yr[k + 1] = yr[k] + I * c - Q * sn; yi[k + 1] = yi[k] + I * sn + Q * c; pw[k + 1] = pw[k] + I * I + Q * Q;
    }
    let best = -1, bs = 0;
    for (let s = Math.round(pred) - win; s <= Math.round(pred) + win; s++) {
      const x = s - a, y = x + L, re = yr[y] - yr[x], im = yi[y] - yi[x], p = pw[y] - pw[x];
      const sc = p > 0 ? (re * re + im * im) / (L * p) : 0;
      if (sc > best) { best = sc; bs = s; }
    }
    if (best > 0.35) {
      this.syncs.push([n, bs]);
      if (this.syncs.length >= 6) this.fit();
    }
    return true;
  }
  private fit() {
    const s = this.syncs, nb = this.nominalB(), sl: number[] = [];
    const stride = Math.max(1, Math.floor((s.length * s.length) / 6000));
    for (let i = 0, c = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) if (s[j][0] - s[i][0] >= 3 && c++ % stride === 0) sl.push((s[j][1] - s[i][1]) / (s[j][0] - s[i][0]));
    let b = sl.length >= 3 ? median(sl) : nb;
    if (!(Math.abs(b / nb - 1) < 0.01)) b = nb;
    this.fitB = b; this.fitA = median(s.map(([i, t]) => t - b * i)); this.fitN = s.length;
  }

  private rxStep() {
    const m = this.mode!, ms = this.fs / 1000;
    while (this.mode && this.nextPeriod < this.periods()) {
      const n = this.nextPeriod;
      if (this.synced < n) { if (!this.findSync(n)) return; this.synced = n; }
      const st = this.lineStart(n);
      if (this.end < st + (m.lineMs + 2) * ms) return;
      this.nextPeriod++;
      this.render(n, st);
      if (n === 11 && this.syncs.length < 4) { this.abort(); return; }
    }
    if (this.mode && this.nextPeriod >= this.periods()) this.finish(true);
  }
  private abort() { this.mode = null; this.pic = null; this.trim(); }
  private finish(complete: boolean) {
    const p = this.pic!, done = this.nextPeriod;
    if (this.syncs.length >= 6) { this.fit(); for (let n = 0; n < done; n++) this.render(n, this.lineStart(n), true); }
    this.mode = null; this.pic = null;
    this.nextVis = this.end; this.trim();
    this.onDone?.(p, complete);
  }

  /** Frequency over absolute samples [a, b) from the summed phase steps (weighted by strength, so the clicks FM makes
   *  in noise, which come with a weak signal, count for little). */
  private freqAt(a: number, b: number) {
    let i = Math.max(1, Math.floor(a) - this.base), j = Math.min(this.len, Math.ceil(b) - this.base);
    if (j <= i) j = i + 1;
    let re = 0, im = 0;
    for (let k = i; k < j && k < this.len; k++) {
      const I = this.bi[k], Q = this.bq[k], pI = this.bi[k - 1], pQ = this.bq[k - 1];
      re += I * pI + Q * pQ; im += Q * pI - I * pQ;
    }
    return LO + (Math.atan2(im, re) * this.fs) / (2 * Math.PI);
  }
  private scan(st: number, c: { at: number; len: number }, w: number) {
    const ms = this.fs / 1000, out = new Float32Array(w), px = (c.len * ms) / w, a0 = st + c.at * ms;
    // At least ~3 samples per pixel (PD 120 has fewer), centred on the pixel.
    const half = Math.max(px, 3) / 2;
    for (let i = 0; i < w; i++) { const m = a0 + (i + 0.5) * px; out[i] = lum(this.freqAt(m - half, m + half) - this.off); }
    return out;
  }
  private render(n: number, st: number, quiet = false) {
    const m = this.mode!, p = this.pic!, W = m.w, o = p.rgba;
    let from = n * m.per, to = from + m.per;
    if (m.colour === 'gbr') {
      const [g, b, r] = m.ch.map((c) => this.scan(st, c, W));
      for (let x = 0; x < W; x++) { const k = (n * W + x) * 4; o[k] = r[x]; o[k + 1] = g[x]; o[k + 2] = b[x]; o[k + 3] = 255; }
    } else if (m.colour === 'pd') {
      const [y0, v, u, y1] = m.ch.map((c) => this.scan(st, c, W));
      for (let x = 0; x < W; x++) { yuv(o, (2 * n * W + x) * 4, y0[x], u[x], v[x]); yuv(o, ((2 * n + 1) * W + x) * 4, y1[x], u[x], v[x]); }
    } else if (m.colour === 'r72') {
      const [y, v, u] = m.ch.map((c) => this.scan(st, c, W));
      for (let x = 0; x < W; x++) yuv(o, (n * W + x) * 4, y[x], u[x], v[x]);
    } else {
      // Robot 36: Y every line, R−Y on even lines and B−Y on odd ones; a pair shares them.
      this.lumaRows[n] = this.scan(st, m.ch[0], W); this.chroma[n] = this.scan(st, m.ch[1], W);
      const e = n & ~1;
      if (n % 2 === 0) { // show it with what we have so far (grey until the B−Y line)
        const y = this.lumaRows[n], v = this.chroma[n];
        for (let x = 0; x < W; x++) yuv(o, (n * W + x) * 4, y[x], 128, v[x]);
        to = from + 1;
      } else if (this.lumaRows[e]) {
        const v = this.chroma[e], u = this.chroma[n];
        for (const r of [e, n]) for (let x = 0; x < W; x++) yuv(o, (r * W + x) * 4, this.lumaRows[r][x], u[x], v[x]);
        from = e; to = n + 1;
      }
    }
    if (to > p.rows) p.rows = to;
    if (!quiet) this.onRows?.(p, from, to);
  }
}

/** Test and demo audio: a picture (rgba, w×h, resampled to the mode's size) as SSTV, VIS included. */
export function encodeSstv(m: SstvMode, rgba: Uint8ClampedArray, w: number, h: number, rate: number, shiftHz = 0): Float32Array {
  const seg: [number, number][] = [[1900, 300], [1200, 10], [1900, 300], [1200, 30]];
  let ones = 0;
  for (let b = 0; b < 7; b++) { const one = (m.vis >> b) & 1; ones += one; seg.push([one ? 1100 : 1300, 30]); }
  seg.push([ones % 2 ? 1100 : 1300, 30], [1200, 30]);
  if (m.lead) seg.push([1200, m.lead]);
  const px = (x: number, y: number) => { const i = (Math.min(h - 1, Math.floor((y * h) / m.h)) * w + Math.min(w - 1, Math.floor((x * w) / m.w))) * 4; return [rgba[i], rgba[i + 1], rgba[i + 2]]; };
  const toYuv = ([r, g, b]: number[]) => [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];
  const hz = (v: number) => 1500 + (Math.max(0, Math.min(255, v)) * 800) / 255;
  for (let n = 0; n < m.h / m.per; n++) {
    // Lay the line out on a timeline of [at, len, values or a tone].
    const parts: [number, number, number[] | number][] = [[m.syncAt, m.syncMs, 1200]];
    const W = m.w, row = (y: number) => Array.from({ length: W }, (_, x) => px(x, y));
    if (m.colour === 'gbr') { const r = row(n); m.ch.forEach((c, i) => parts.push([c.at, c.len, r.map((p) => hz(p[[1, 2, 0][i]]))])); }
    else if (m.colour === 'pd') {
      const a = row(2 * n).map(toYuv), b = row(2 * n + 1).map(toYuv);
      parts.push([m.ch[0].at, m.ch[0].len, a.map((p) => hz(p[0]))], [m.ch[1].at, m.ch[1].len, a.map((p, i) => hz((p[2] + b[i][2]) / 2))], [m.ch[2].at, m.ch[2].len, a.map((p, i) => hz((p[1] + b[i][1]) / 2))], [m.ch[3].at, m.ch[3].len, b.map((p) => hz(p[0]))]);
    } else if (m.colour === 'r72') {
      const a = row(n).map(toYuv);
      parts.push([m.ch[0].at, m.ch[0].len, a.map((p) => hz(p[0]))], [150, 4.5, 1500], [154.5, 1.5, 1900], [m.ch[1].at, m.ch[1].len, a.map((p) => hz(p[2]))], [225, 4.5, 2300], [229.5, 1.5, 1900], [m.ch[2].at, m.ch[2].len, a.map((p) => hz(p[1]))]);
    } else {
      const a = row(n).map(toYuv), odd = n % 2;
      parts.push([m.ch[0].at, m.ch[0].len, a.map((p) => hz(p[0]))], [100, 4.5, odd ? 2300 : 1500], [104.5, 1.5, 1900], [m.ch[1].at, m.ch[1].len, a.map((p) => hz(odd ? p[1] : p[2]))]);
    }
    parts.sort((x, y) => x[0] - y[0]);
    let t = 0;
    for (const [at, len, v] of parts) {
      if (at > t + 1e-6) seg.push([1500, at - t]);
      if (typeof v === 'number') seg.push([v, len]); else for (const f of v) seg.push([f, len / v.length]);
      t = at + len;
    }
    if (m.lineMs > t + 1e-6) seg.push([1500, m.lineMs - t]);
  }
  const total = seg.reduce((s, [, d]) => s + d, 0);
  const out = new Float32Array(Math.ceil((total / 1000) * rate) + 1);
  let ph = 0, tEnd = 0, i = 0;
  for (const [f, d] of seg) {
    tEnd += (d / 1000) * rate;
    const dp = (2 * Math.PI * (f + shiftHz)) / rate;
    while (i < tEnd && i < out.length) { out[i++] = Math.sin(ph); ph += dp; }
  }
  return out;
}
