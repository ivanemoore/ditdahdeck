// A fake (tr)uSDX answering its small Kenwood TS-480 subset. Used for Demo mode and tests.
import type { Transport } from '../radio/types';

export class SimTrUsdxTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated (tr)uSDX';
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private buf = '';
  private open_ = false;
  fa = 7_074_000; mode = '2'; tx = 0;
  /** Commands it didn't know (answered "?;"). */
  unknown: string[] = [];

  async open() { this.open_ = true; }
  async close() { this.open_ = false; }
  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf += this.dec.decode(data);
    let i: number;
    while ((i = this.buf.indexOf(';')) >= 0) { const c = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); if (c) this.exec(c); }
  }
  private reply(s: string) { setTimeout(() => this.onData?.(this.enc.encode(s)), 4); }
  private exec(c: string) {
    const cmd = c.slice(0, 2), p = c.slice(2);
    const n11 = (n: number) => String(n).padStart(11, '0');
    switch (cmd) {
      case 'ID': return this.reply('ID020;');
      case 'FA': if (p) { this.fa = +p; return; } return this.reply(`FA${n11(this.fa)};`);
      case 'MD': if (p) { this.mode = p; return; } return this.reply(`MD${this.mode};`);
      case 'IF': return this.reply(`IF${n11(this.fa)}     +000000000${this.tx}${this.mode}00000 ;`);
      case 'TX': this.tx = 1; return;
      case 'RX': this.tx = 0; return;
      default: this.unknown.push(c); return this.reply('?;');
    }
  }
}
