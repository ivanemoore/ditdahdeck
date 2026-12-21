// RTTY: 5-bit Baudot (ITA2 with the usual amateur figures), 45.45 baud, 170 Hz shift, 1 start bit,
// 5 data bits (least significant first) and 1.5 stop bits. AFSK encoder and a two-tone receiver.
export const RTTY_BAUD = 45.45;
export const RTTY_SHIFT = 170;

const LTRS = 31, FIGS = 27;
const LETTERS = ['\0', 'E', '\n', 'A', ' ', 'S', 'I', 'U', '\r', 'D', 'R', 'J', 'N', 'F', 'C', 'K', 'T', 'Z', 'L', 'W', 'H', 'Y', 'P', 'Q', 'O', 'B', 'G', '', 'M', 'X', 'V', ''];
const FIGURES = ['\0', '3', '\n', '-', ' ', "'", '8', '7', '\r', '$', '4', '\u0007', ',', '!', ':', '(', '5', '"', ')', '2', '#', '6', '0', '1', '9', '?', '&', '', '.', '/', ';', ''];
const L_CODE = new Map<string, number>(), F_CODE = new Map<string, number>();
LETTERS.forEach((c, i) => { if (c && i !== LTRS && i !== FIGS) L_CODE.set(c, i); });
FIGURES.forEach((c, i) => { if (c && i !== LTRS && i !== FIGS && !L_CODE.has(c)) F_CODE.set(c, i); });

/** Text → Baudot codes, with LTRS/FIGS shifts. Unsupported characters are dropped. */
export function baudotCodes(text: string): number[] {
  const out: number[] = [LTRS, LTRS];
  let figs = false;
  for (const raw of text.toUpperCase().replace(/\r?\n/g, '\r\n')) {
    if (L_CODE.has(raw) && !F_CODE.has(raw)) {
      const both = raw === ' ' || raw === '\r' || raw === '\n';
      if (figs && !both) { out.push(LTRS); figs = false; }
      out.push(L_CODE.get(raw)!);
      if (raw === ' ') figs = false; // receivers unshift on space
    } else if (F_CODE.has(raw)) {
      if (!figs) { out.push(FIGS); figs = true; }
      out.push(F_CODE.get(raw)!);
    }
  }
  return out;
}

export interface RttyOpts { baud?: number; shift?: number; reverse?: boolean }

/**
 * RTTY audio: mark idle, the text, mark tail. `centerHz` is midway between the tones. Mark is the higher tone
 * (the usual sense with the radio in USB/DATA-U); `reverse` swaps them.
 */
export function encodeRtty(text: string, centerHz: number, sampleRate: number, o: RttyOpts = {}, amp = 0.8): Float32Array {
  const baud = o.baud ?? RTTY_BAUD, shift = o.shift ?? RTTY_SHIFT;
  const mark = centerHz + (o.reverse ? -shift / 2 : shift / 2), space = centerHz + (o.reverse ? shift / 2 : -shift / 2);
  const bits: number[] = [];
  const idle = (n: number) => { for (let i = 0; i < n; i++) bits.push(1); };
  idle(Math.round(baud * 0.5)); // half a second of mark so receivers settle
  for (const c of baudotCodes(`\r\n${text}\r\n`).concat([LTRS])) {
    bits.push(0);
    for (let b = 0; b < 5; b++) bits.push((c >> b) & 1);
    bits.push(1, 1.5); // stop: 1.5 bits of mark (1.5 marks a half-length bit)
  }
  idle(Math.round(baud * 0.25));
  const sps = sampleRate / baud;
  let n = 0;
  for (const b of bits) n += b === 1.5 ? sps / 2 : sps;
  const out = new Float32Array(Math.ceil(n) + 1);
  let ph = 0, t = 0, k = 0;
  for (const b of bits) {
    t += b === 1.5 ? sps / 2 : sps;
    const f = b === 0 ? space : mark;
    const w = (2 * Math.PI * f) / sampleRate;
    for (; k < t && k < out.length; k++) { out[k] = amp * Math.sin(ph); ph += w; if (ph > 2 * Math.PI) ph -= 2 * Math.PI; }
  }
  // short ramps at both ends
  const r = Math.min(Math.round(sampleRate * 0.005), out.length >> 2);
  for (let i = 0; i < r; i++) { const g = i / r; out[i] *= g; out[k - 1 - i] *= g; }
  return out.subarray(0, k);
}

/** Streaming RTTY receiver: two matched filters, an asynchronous start-bit framer and optional AFC. */
export class RttyDecoder {
  onChar: ((ch: string) => void) | null = null;
  /** 0..1: how cleanly the bits separate. */
  quality = 0;
  /** Minimum average bit clarity (0..1) for a character to be printed. */
  squelch = 0.65;
  afc = true;
  /** Unshift on space (most RTTY operators expect this). */
  usos = true;
  center: number;
  private shift: number; private baud: number; private reverse: boolean;
  private sps: number;
  private len: number;
  private buf: Float64Array; // ring of (markI, markQ, spaceI, spaceQ) per sample for the box filters
  private pos = 0;
  private mi = 0; private mq = 0; private si = 0; private sq = 0;
  private pm = 0; private ps = 0;
  private c1 = 1; private s1 = 0; private c2 = 1; private s2 = 0;
  private r1c = 1; private r1s = 0; private r2c = 1; private r2s = 0;
  private state: 'idle' | 'frame' = 'idle';
  private t = 0;            // samples since the start-bit edge
  private bitsGot = 0;
  private code = 0;
  private conf = 0;
  private prev = 1;
  private figs = false;
  private n = 0;
  private lastMI = 0; private lastMQ = 0; private lastSI = 0; private lastSQ = 0;
  private freqErr = 0;
  private alpha: number;

  constructor(centerHz: number, private rate: number, o: RttyOpts = {}) {
    this.center = centerHz;
    this.shift = o.shift ?? RTTY_SHIFT; this.baud = o.baud ?? RTTY_BAUD; this.reverse = !!o.reverse;
    this.sps = rate / this.baud;
    this.len = Math.max(4, Math.round(this.sps));
    this.buf = new Float64Array(this.len * 4);
    this.alpha = 1 / (rate * 0.25); // each tone's level, averaged over ~¼ s (copes with selective fading)
    this.tune();
  }
  setFreq(hz: number) { this.center = hz; this.tune(); this.state = 'idle'; }
  setReverse(r: boolean) { this.reverse = r; this.tune(); }
  get freq() { return this.center; }
  private tune() {
    const mark = this.center + (this.reverse ? -1 : 1) * this.shift / 2, space = this.center - (this.reverse ? -1 : 1) * this.shift / 2;
    const w1 = (2 * Math.PI * mark) / this.rate, w2 = (2 * Math.PI * space) / this.rate;
    this.r1c = Math.cos(w1); this.r1s = Math.sin(w1); this.r2c = Math.cos(w2); this.r2s = Math.sin(w2);
  }

  process(x: Float32Array) {
    const L = this.len, b = this.buf;
    for (let k = 0; k < x.length; k++) {
      const v = x[k];
      // rotate the two local oscillators
      let c = this.c1 * this.r1c - this.s1 * this.r1s; this.s1 = this.s1 * this.r1c + this.c1 * this.r1s; this.c1 = c;
      c = this.c2 * this.r2c - this.s2 * this.r2s; this.s2 = this.s2 * this.r2c + this.c2 * this.r2s; this.c2 = c;
      const p = this.pos * 4;
      const a0 = v * this.c1, a1 = -v * this.s1, a2 = v * this.c2, a3 = -v * this.s2;
      this.mi += a0 - b[p]; this.mq += a1 - b[p + 1]; this.si += a2 - b[p + 2]; this.sq += a3 - b[p + 3];
      b[p] = a0; b[p + 1] = a1; b[p + 2] = a2; b[p + 3] = a3;
      this.pos = (this.pos + 1) % L;
      if (++this.n % 4096 === 0) { // keep the oscillators on the unit circle and the sums honest
        const g1 = 1 / Math.hypot(this.c1, this.s1), g2 = 1 / Math.hypot(this.c2, this.s2);
        this.c1 *= g1; this.s1 *= g1; this.c2 *= g2; this.s2 *= g2;
        this.mi = 0; this.mq = 0; this.si = 0; this.sq = 0;
        for (let j = 0; j < L; j++) { this.mi += b[j * 4]; this.mq += b[j * 4 + 1]; this.si += b[j * 4 + 2]; this.sq += b[j * 4 + 3]; }
      }
      const m = this.mi * this.mi + this.mq * this.mq, s = this.si * this.si + this.sq * this.sq;
      // slow averages of each tone's level (automatic threshold for selective fading)
      if (m > s) this.pm += (m - this.pm) * this.alpha; else this.ps += (s - this.ps) * this.alpha;
      const norm = this.pm > 0 && this.ps > 0;
      const mm = norm ? m / this.pm : m, ss = norm ? s / this.ps : s;
      const d = (mm - ss) / (mm + ss + 1e-12); // +1 mark … −1 space
      this.step(d >= 0 ? 1 : 0, Math.abs(d));
      if (this.afc && (this.n & 63) === 0) this.track(m, s);
    }
  }

  private track(m: number, s: number) {
    // Phase advance of the dominant tone's filtered output → frequency error.
    const isMark = m > s * 4, isSpace = s > m * 4;
    if (isMark || isSpace) {
      const I = isMark ? this.mi : this.si, Q = isMark ? this.mq : this.sq;
      const lI = isMark ? this.lastMI : this.lastSI, lQ = isMark ? this.lastMQ : this.lastSQ;
      const dphi = Math.atan2(Q * lI - I * lQ, I * lI + Q * lQ);
      const hz = (dphi / (2 * Math.PI)) * (this.rate / 64);
      if (Number.isFinite(hz) && Math.abs(hz) < 30) this.freqErr = this.freqErr * 0.98 + hz * 0.02;
      if (Math.abs(this.freqErr) > 2) { this.center += this.freqErr * 0.05; this.tune(); }
    }
    this.lastMI = this.mi; this.lastMQ = this.mq; this.lastSI = this.si; this.lastSQ = this.sq;
  }

  private step(bit: number, conf: number) {
    if (this.state === 'idle') {
      if (this.prev === 1 && bit === 0) { this.state = 'frame'; this.t = 0; this.bitsGot = 0; this.code = 0; }
      this.prev = bit;
      return;
    }
    this.t++;
    const sps = this.sps;
    // The edge is seen when the one-bit box filter is half full, so bit k fills the filter (k + ½) bits later.
    const at = (k: number) => Math.round((k + 0.5) * sps);
    if (this.t === at(0)) { if (bit !== 0) { this.state = 'idle'; this.prev = bit; } else this.conf = conf; return; } // false start
    for (let k = 1; k <= 5; k++) {
      if (this.t === at(k)) { this.code |= bit << (k - 1); this.bitsGot++; this.conf += conf; return; }
    }
    if (this.t === at(6)) {
      this.state = 'idle'; this.prev = bit;
      const q = (this.conf + conf) / 7;
      this.quality = this.quality * 0.7 + q * 0.3;
      if (bit === 1 && q >= this.squelch) this.emit(this.code);
    }
  }

  private emit(c: number) {
    if (c === LTRS) { this.figs = false; return; }
    if (c === FIGS) { this.figs = true; return; }
    const ch = (this.figs ? FIGURES : LETTERS)[c];
    if (c === 4 && this.usos) this.figs = false;
    if (ch && ch !== '\0' && ch !== '\u0007') this.onChar?.(ch === '\r' ? '' : ch);
  }
}
