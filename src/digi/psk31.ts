// BPSK31 / BPSK63 / BPSK125: varicode, cosine-shaped phase reversals. Encoder and a small decoder with AFC.
export const PSK31_BAUD = 31.25;
/** Baud rates of the BPSK modes. */
export const PSK_BAUDS: Record<string, number> = { PSK31: 31.25, PSK63: 62.5, PSK125: 125 };

// G3PLX varicode, ASCII 0–127. No code contains "00"; characters are separated by "00".
const VARICODE = [
  '1010101011', '1011011011', '1011101101', '1101110111', '1011101011', '1101011111', '1011101111', '1011111101',
  '1011111111', '11101111', '11101', '1101101111', '1011011101', '11111', '1101110101', '1110101011',
  '1011110111', '1011110101', '1110101101', '1110101111', '1101011011', '1101101011', '1101101101', '1101010111',
  '1101111011', '1101111101', '1110110111', '1101010101', '1101011101', '1110111011', '1011111011', '1101111111',
  '1', '111111111', '101011111', '111110101', '111011011', '1011010101', '1010111011', '101111111',
  '11111011', '11110111', '101101111', '111011111', '1110101', '110101', '1010111', '110101111',
  '10110111', '10111101', '11101101', '11111111', '101110111', '101011011', '101101011', '110101101',
  '110101011', '110110111', '11110101', '110111101', '111101101', '1010101', '111010111', '1010101111',
  '1010111101', '1111101', '11101011', '10101101', '10110101', '1110111', '11011011', '11111101',
  '101010101', '1111111', '111111101', '101111101', '11010111', '10111011', '11011101', '10101011',
  '11010101', '111011101', '10101111', '1101111', '1101101', '101010111', '110110101', '101011101',
  '101110101', '101111011', '1010101101', '111110111', '111101111', '111111011', '1010111111', '101101101',
  '1011011111', '1011', '1011111', '101111', '101101', '11', '111101', '1011011',
  '101011', '1101', '111101011', '10111111', '11011', '111011', '1111', '111',
  '111111', '110111111', '10101', '10111', '101', '110111', '1111011', '1101011',
  '11011111', '1011101', '111010101', '1010110111', '110111011', '1010110101', '1011010111', '1110110101',
];
const DECODE = new Map(VARICODE.map((c, i) => [c, i]));
export const varicode = (ch: string) => VARICODE[ch.charCodeAt(0)] ?? VARICODE[63];
export const varicodeTable = () => VARICODE.slice();

/** Text → bit string (preamble of reversals, characters each followed by "00"). */
export function pskBits(text: string, preamble = 32): string {
  let bits = '0'.repeat(preamble);
  for (const ch of text) { const c = ch.charCodeAt(0); if (c < 128) bits += VARICODE[c] + '00'; }
  return bits;
}

/** Generate PSK31 audio: preamble, text, carrier tail with a smooth ramp at both ends. */
export function encodePsk31(text: string, audioHz: number, sampleRate: number, amp = 0.8, tailSymbols = 24, baud = PSK31_BAUD): Float32Array {
  const k = Math.round(baud / PSK31_BAUD); // faster modes: longer preamble/tail in symbols
  const bits = pskBits(text, 32 * k) + '1'.repeat(tailSymbols * k);
  const sps = sampleRate / baud;
  const total = Math.ceil((bits.length + 1) * sps);
  const out = new Float32Array(total);
  const w = (2 * Math.PI * audioHz) / sampleRate;
  let sign = 1;
  let n = 0;
  // ramp up (half symbol)
  const ramp = Math.round(sps / 2);
  for (let i = 0; i < ramp; i++, n++) out[n] = amp * Math.sin(w * n) * Math.sin((Math.PI / 2) * (i / ramp));
  for (let b = 0; b < bits.length; b++) {
    const start = Math.round(ramp + b * sps), end = Math.round(ramp + (b + 1) * sps);
    for (let k = start; k < end && k < total; k++) {
      const t = (k - start) / (end - start);
      const env = bits[b] === '0' ? sign * Math.cos(Math.PI * t) : sign;
      out[k] = amp * env * Math.sin(w * k);
    }
    if (bits[b] === '0') sign = -sign;
    n = end;
  }
  for (let i = 0; i < ramp && n < total; i++, n++) out[n] = amp * sign * Math.sin(w * n) * Math.cos((Math.PI / 2) * (i / ramp));
  return out.subarray(0, n);
}

/** Streaming BPSK receiver (PSK31/63/125) at one audio frequency. */
export class Psk31Decoder {
  freq: number;
  onChar: ((ch: string) => void) | null = null;
  quality = 0;          // 0..1 (how cleanly symbols land on 0°/180°)
  squelch = 0.45;
  afc = true;
  private phase = 0;
  private subLen: number;
  private subPos = 0;
  private si = 0; private sq = 0;
  private ringI = new Float64Array(16); private ringQ = new Float64Array(16);
  private k = 0;
  private mag = new Float64Array(16);
  private best = 0;
  private prevI = 0; private prevQ = 0;
  private bits = '';
  private q2r = 0; private q2i = 0;

  constructor(freq: number, private rate: number, readonly baud = PSK31_BAUD) {
    this.freq = freq;
    this.subLen = rate / baud / 16;
  }

  setFreq(hz: number) { this.freq = hz; this.bits = ''; this.quality = 0; }

  process(x: Float32Array) {
    const tw = 2 * Math.PI / this.rate;
    for (let n = 0; n < x.length; n++) {
      this.phase += tw * this.freq;
      if (this.phase > Math.PI * 2) this.phase -= Math.PI * 2;
      this.si += x[n] * Math.cos(this.phase);
      this.sq -= x[n] * Math.sin(this.phase);
      this.subPos += 1;
      if (this.subPos >= this.subLen) { this.subPos -= this.subLen; this.sub(this.si, this.sq); this.si = 0; this.sq = 0; }
    }
  }

  private sub(i: number, q: number) {
    const p = this.k & 15;
    this.ringI[p] = i; this.ringQ[p] = q;
    this.k++;
    let I = 0, Q = 0;
    for (let j = 0; j < 16; j++) { I += this.ringI[j]; Q += this.ringQ[j]; }
    const m = Math.hypot(I, Q);
    this.mag[p] = this.mag[p] * 0.97 + m * 0.03;
    if (this.k % 256 === 0) { // re-pick the sampling phase every 16 symbols, with a little hysteresis
      let b = this.best;
      for (let j = 0; j < 16; j++) if (this.mag[j] > this.mag[b] * 1.05) b = j;
      this.best = b;
    }
    if (p === this.best) this.symbol(I, Q);
  }

  private symbol(I: number, Q: number) {
    const re = I * this.prevI + Q * this.prevQ;
    const im = Q * this.prevI - I * this.prevQ;
    this.prevI = I; this.prevQ = Q;
    if (re === 0 && im === 0) return;
    const d = Math.atan2(im, re);
    // Track e^{i·2d}: its length says how cleanly symbols fall on 0°/180° (whatever the frequency error),
    // and its angle/2 is the phase drift per symbol = the frequency error.
    this.q2r = this.q2r * 0.92 + 0.08 * Math.cos(2 * d);
    this.q2i = this.q2i * 0.92 + 0.08 * Math.sin(2 * d);
    this.quality = Math.hypot(this.q2r, this.q2i);
    const drift = Math.atan2(this.q2i, this.q2r) / 2;
    if (this.afc && this.quality > 0.5) this.freq += (drift / (2 * Math.PI)) * this.baud * 0.1;
    let rel = d - drift;
    if (rel > Math.PI) rel -= 2 * Math.PI; else if (rel < -Math.PI) rel += 2 * Math.PI;
    const bit = Math.abs(rel) < Math.PI / 2 ? '1' : '0';
    this.bits += bit;
    if (this.bits.endsWith('00')) {
      const code = this.bits.slice(0, -2).replace(/^0+/, '');
      this.bits = '';
      if (code && this.quality >= this.squelch) {
        const c = DECODE.get(code);
        if (c !== undefined && (c >= 32 || c === 10 || c === 13)) this.onChar?.(String.fromCharCode(c));
      }
    } else if (this.bits.length > 16) this.bits = this.bits.slice(-16);
  }
}
