// A fake QMX answering Kenwood-style CAT. Used for Demo mode and tests.
import type { Transport } from '../radio/types';

export class SimQmxTransport implements Transport {
  /** Test fixture: a menu with a display-only voltage item (MM discovery). Off = the menu answers ?; as unknown. */
  voltMenu = false;
  private mm(p: string): string {
    if (!this.voltMenu) return '?;';
    const items: Record<string, string> = { '0?': '0|0|Audio', '1?': '0|0|System config', '2?': '0|0|Diagnostics', '2|0?': '6|5|Supply voltage', '2|0': '12.4' };
    const r = items[p];
    return r ? `MM${r};` : '?;';
  }
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated QMX';
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private buf = '';
  private open_ = false;
  fa = 14_074_000; fb = 7_030_000; mode = '2'; tx = 0; rxVfo = 0; split = 0; ks = 20; ss = 0;
  sent: string[] = [];          // CW text queued with KY
  private cwBusyUntil = 0;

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
      case 'OM': return this.reply('OMQC;');
      case 'ID': return this.reply('ID020;');
      case 'VN': return this.reply('VN1_01_005QMX;');
      case 'AI': return;
      case 'FA': if (p) { this.fa = +p; return; } return this.reply(`FA${n11(this.fa)};`);
      case 'FB': if (p) { this.fb = +p; return; } return this.reply(`FB${n11(this.fb)};`);
      case 'FR': if (p) { this.rxVfo = Math.min(1, +p); return; } return this.reply(`FR${this.rxVfo};`);
      case 'FT': return;
      case 'SP': if (p) { this.split = +p; return; } return this.reply(`SP${this.split};`);
      case 'SS': if (p) { this.ss = +p; return; } return this.reply(`SS${this.ss};`);
      case 'MD': if (p) { this.mode = p; return; } return this.reply(`MD${this.mode};`);
      case 'IF': {
        const f = this.rxVfo ? this.fb : this.fa;
        return this.reply(`IF${n11(f)}     +000000000${this.tx}${this.mode === '8' ? '3' : this.mode}${this.rxVfo}0${this.split}00 ;`);
      }
      case 'TQ': if (p) { this.tx = +p; return; } return this.reply(`TQ${this.tx};`);
      case 'TX': this.tx = 1; return;
      case 'RX': this.tx = 0; return;
      case 'KS': if (p) { this.ks = +p; return; } return this.reply(`KS${String(this.ks).padStart(3, '0')};`);
      case 'KY':
        if (!p) return this.reply(`KY${Date.now() < this.cwBusyUntil ? 0 : 2};`);
        if (p.length > 81) return this.reply('?;');
        this.sent.push(p.slice(1)); this.cwBusyUntil = Date.now() + 60; return;
      case 'PC': return this.reply(`PC${this.tx ? 45 : 50};`);
      case 'SW': return this.reply(this.tx || this.mode === '8' ? 'SW135;' : 'SW;');
      case 'SM': return this.reply(`SM0${String(Math.round(30 + 20 * Math.random())).padStart(4, '0')};`);
      case 'MM': return this.reply(this.mm(p));
      default: return this.reply('?;');
    }
  }
}
