// A fake FT-817/857/897 answering the 5-byte binary CAT. Used for Demo mode and tests.
import type { Transport } from '../radio/types';
import { bcd4ToFreq, freqToBcd4 } from '../radio/ft817';

export class SimFt817Transport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated FT-817';
  private buf: number[] = [];
  private open_ = false;
  freq = 14_074_000; mode = 0x01; ptt = false; split = false; vfoB = 7_030_000;
  private reply(b: number[]) { setTimeout(() => this.onData?.(new Uint8Array(b)), 3); }
  async open() { this.open_ = true; }
  async close() { this.open_ = false; }
  async write(d: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf.push(...d);
    while (this.buf.length >= 5) { const c = this.buf.splice(0, 5); this.exec(c); }
  }
  private exec(c: number[]) {
    switch (c[4]) {
      case 0x01: this.freq = bcd4ToFreq(c); return;
      case 0x03: return this.reply([...freqToBcd4(this.freq), this.mode]);
      case 0x07: this.mode = c[0]; return;
      case 0x08: this.reply([this.ptt ? 0xf0 : 0x00]); this.ptt = true; return;
      case 0x88: this.reply([this.ptt ? 0x00 : 0xf0]); this.ptt = false; return;
      case 0x02: this.split = true; return;
      case 0x82: this.split = false; return;
      case 0x81: { const f = this.freq; this.freq = this.vfoB; this.vfoB = f; return; }
      case 0xe7: return this.reply([Math.round(4 + 4 * Math.random()) & 0x0f]);
      case 0xf7: return this.reply([(this.ptt ? 0x00 : 0x80) | (this.split ? 0x20 : 0) | (this.ptt ? 9 : 0)]);
      default: return; // unknown: the radio says nothing
    }
  }
}
