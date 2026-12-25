// A fake Kenwood or Elecraft radio answering Kenwood-style CAT. Used for Demo mode, tests and Find my radio's tests.
import type { Transport } from '../radio/types';
import { KENWOOD_MODELS, type KenwoodId } from '../radio/kenwood';

export class SimKenwoodTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label: string;
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private buf = '';
  private open_ = false;
  fa = 14_074_000; fb = 14_076_000; mode = '2'; data = 0; dt = 0; tx = 0; txCmd = ''; rxVfo = 0; txVfo = 0; tb = 0;
  ks = 22; pc = 50; tuned = '';
  /** Everything it was sent, in order (tests). */
  log: string[] = [];
  /** CW text queued with KY (without the command's own prefix). */
  sent: string[] = [];
  private kyFull = 0;

  constructor(public model: KenwoodId = 'ts590', public idOverride?: string) {
    this.label = `Simulated ${KENWOOD_MODELS[model].label}`;
    this.pc = Math.min(50, KENWOOD_MODELS[model].maxW);
  }
  private get elecraft() { return KENWOOD_MODELS[this.model].maker === 'Elecraft'; }
  private get id() { return this.idOverride ?? KENWOOD_MODELS[this.model].ids[this.model === 'ts590' ? 1 : 0]; }

  async open() { this.open_ = true; }
  async close() { this.open_ = false; }
  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf += this.dec.decode(data);
    let i: number;
    while ((i = this.buf.indexOf(';')) >= 0) { const c = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); if (c) { this.log.push(c); this.exec(c); } }
  }
  private reply(s: string) { setTimeout(() => { if (this.open_) this.onData?.(this.enc.encode(s)); }, 3); }
  private exec(c: string) {
    const cmd = c.slice(0, 2), p = c.slice(2);
    const n11 = (n: number) => String(n).padStart(11, '0');
    const ts990 = this.model === 'ts990';
    switch (cmd) {
      case 'ID': return this.reply(`ID${this.id};`);
      case 'AI': return;
      case 'OM':
        if (this.elecraft) {
          if (p) return this.reply('?;');
          const tail = this.model === 'kx2' ? '01' : this.model === 'kx3' ? '02' : '00';
          return this.reply(`OM AP----${this.model === 'k3' ? 'R' : '-'}---${tail};`);
        }
        if (!ts990) return this.reply('?;');
        if (p.length >= 2) { this.mode = p[1]; return; }
        return this.reply(`OM0${this.mode};`);
      case 'K4': return this.model === 'k4' ? this.reply('K40;') : this.reply('?;');
      case 'FA': if (p) { this.fa = +p; return; } return this.reply(`FA${n11(this.fa)};`);
      case 'FB': if (p) { this.fb = +p; return; } return this.reply(`FB${n11(this.fb)};`);
      case 'FR': if (p) { this.rxVfo = +p; return; } return this.reply(`FR${this.rxVfo};`);
      case 'FT': if (p) { this.txVfo = +p; return; } return this.reply(`FT${this.txVfo};`);
      case 'TB': if (!ts990) return this.reply('?;'); if (p) { this.tb = +p; return; } return this.reply(`TB${this.tb};`);
      case 'MD': if (ts990) return this.reply('?;'); if (p) { this.mode = p; return; } return this.reply(`MD${this.mode};`);
      case 'DA': if (this.model !== 'ts590' && this.model !== 'ts890') return this.reply('?;'); if (p) { this.data = +p; return; } return this.reply(`DA${this.data};`);
      case 'DT': if (!this.elecraft) return this.reply('?;'); if (p) { this.dt = +p; return; } return this.reply(`DT${this.dt};`);
      case 'IF': {
        const f = this.rxVfo ? this.fb : this.fa;
        const split = this.rxVfo !== this.txVfo ? 1 : 0;
        return this.reply(`IF${n11(f)}     +000000000${this.tx}${ts990 ? '2' : this.mode}${this.rxVfo}0${split}00 ;`);
      }
      case 'TX': this.tx = 1; this.txCmd = c; return;
      case 'RX': this.tx = 0; return;
      case 'TQ': return this.reply(`TQ${this.tx};`);
      case 'KS': if (p) { this.ks = +p; return; } return this.reply(`KS${String(this.ks).padStart(3, '0')};`);
      case 'PC': if (p) { this.pc = +p; return; } return this.reply(`PC${String(this.pc).padStart(3, '0')};`);
      case 'KY':
        if (!p) { const full = this.kyFull > 0; if (full) this.kyFull--; return this.reply(`KY${full ? 1 : 0};`); }
        this.sent.push(p.slice(1)); return;
      case 'SM': return this.reply(this.elecraft ? `SM${String(5).padStart(4, '0')};` : ts990 ? 'SM0020;' : 'SM00010;');
      case 'RM': return this.reply(this.tx ? 'RM10004;' : 'RM10000;');
      case 'AC': this.tuned = c; return;
      case 'SW': this.tuned = c; return;
      default: return this.reply('?;');
    }
  }
  /** Test fixture: the next n "KY;" answers say the buffer is full. */
  fillKy(n: number) { this.kyFull = n; }
}
