// A fake FT-710 that answers CAT commands. Used for "Demo mode" and automated tests.
import type { Transport } from '../radio/types';

export class SimFt710Transport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated FT-710';
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private buf = '';
  private open_ = false;
  // radio state
  fa = 14_074_000; fb = 7_074_000; mode = 'C'; tx = 0; pc = 50; vs = 0; ks = 22; st = 0;
  /** Other Yaesu models (tests): ID answer, the FTX-1's 5-digit IF channel and PC1/PC2 power, FT split, RT/XT clarifier. */
  id = '0800'; ftx1 = false; ftxHead: 1 | 2 = 1; ft = 0; rt = 0; xt = 0; clar = 0;
  keyer: Record<string, string> = {};
  played: string[] = [];
  /** The radio's keyer is sending a memory (KY). */
  keyerOn = false;
  tuning = false;
  bkin = false;
  textMemory = true; // false = memory set to MESSAGE in the radio's menu

  async open() { this.open_ = true; }
  async close() { this.open_ = false; }

  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf += this.dec.decode(data);
    let i: number;
    while ((i = this.buf.indexOf(';')) >= 0) {
      const c = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 1);
      if (c) this.exec(c);
    }
  }

  private reply(s: string) {
    // Answer asynchronously, like a real serial link.
    setTimeout(() => this.onData?.(this.enc.encode(s)), 5);
  }

  /** Rig-panel settings: read form → current answer. */
  panel: Record<string, string> = {
    PA0: 'PA01', RA0: 'RA00', GT0: 'GT04', SH0: 'SH0013', IS0: 'IS00+0000', NA0: 'NA00', NB0: 'NB00', NL0: 'NL0005',
    NR0: 'NR00', RL0: 'RL008', BC0: 'BC00', BP00: 'BP00000', BP01: 'BP01100', ST: 'ST0', CF000: 'CF00000000',
    CF001: 'CF001+0000', CO00: 'CO000000', CO02: 'CO020000', PB0: 'PB00',
    KR: 'KR1', SD: 'SD0200', ML0: 'ML0000', ML1: 'ML1050',
    EX030115: 'EX03011500', // TX TIME OUT TIMER: off
  };
  private exec(c: string) {
    const pk = Object.keys(this.panel).sort((a, b) => b.length - a.length).find((k) => c.startsWith(k));
    if (pk) { if (c === pk) this.reply(`${this.panel[pk]};`); else this.panel[pk] = c; return; }
    if (c === 'RC') { this.panel.CF001 = 'CF001+0000'; this.clar = 0; return; }
    const cmd = c.slice(0, 2), p = c.slice(2);
    const n9 = (n: number) => String(n).padStart(9, '0');
    switch (cmd) {
      case 'ID': return this.reply(`ID${this.id};`);
      case 'FT': if (p) { this.ft = p === '3' ? 1 : 0; return; } return this.reply(`FT${this.ft};`);
      case 'RT': if (p) { this.rt = +p; return; } return this.reply(`RT${this.rt};`);
      case 'XT': if (p) { this.xt = +p; return; } return this.reply(`XT${this.xt};`);
      case 'RU': this.clar += +p; return;
      case 'RD': this.clar -= +p; return;
      case 'AI': return;
      case 'FA': if (p) { this.fa = +p; return; } return this.reply(`FA${n9(this.fa)};`);
      case 'FB': if (p) { this.fb = +p; return; } return this.reply(`FB${n9(this.fb)};`);
      case 'MD': if (p.length === 2) { this.mode = p[1]; return; } return this.reply(`MD0${this.mode};`);
      case 'IF': return this.reply(`IF${this.ftx1 ? '00001' : '001'}${n9(this.fa)}${this.clar < 0 ? '-' : '+'}${String(Math.abs(this.clar)).padStart(4, '0')}${this.rt}${this.xt}${this.mode}00000;`);
      case 'TX':
        if (p === '0' && this.tuning) { (globalThis as { __simTuneTx0?: number }).__simTuneTx0 = ((globalThis as { __simTuneTx0?: number }).__simTuneTx0 ?? 0) + 1; return; }
        if (p) { if (p === '0' && this.keyerOn) { this.keyerOn = false; (globalThis as { __simKeyerCut?: number }).__simKeyerCut = ((globalThis as { __simKeyerCut?: number }).__simKeyerCut ?? 0) + 1; } this.tx = +p; return; }
        return this.reply(`TX${this.tx};`);
      case 'PC':
        if (this.ftx1) { if (p) { this.pc = parseFloat(p.slice(1)); return; } return this.reply(`PC${this.ftxHead}${this.ftxHead === 1 && this.pc % 1 ? this.pc.toFixed(1) : String(Math.round(this.pc)).padStart(3, '0')};`); }
        if (p) { this.pc = +p; return; } return this.reply(`PC${String(this.pc).padStart(3, '0')};`);
      case 'VS': if (p) { this.vs = +p; return; } return this.reply(`VS${this.vs};`);
      case 'SV': [this.fa, this.fb] = [this.fb, this.fa]; return;
      case 'ST': if (p) { this.st = +p; return; } return this.reply(`ST${this.st};`);
      case 'AC':
        // Tuner: AC003 starts a tune on the FT-710. Like the radio, it transmits for a few seconds.
        if (p === '003') {
          (globalThis as { __simTunes?: number[] }).__simTunes = [...((globalThis as { __simTunes?: number[] }).__simTunes ?? []), this.pc];
          // The real radio carries on tuning through a TX0 (and keeps reporting TX1), so a TX0 meanwhile changes nothing.
          this.tx = 1; this.tuning = true; setTimeout(() => { this.tx = 0; this.tuning = false; }, 3000);
          return;
        }
        return this.reply('AC001;');
      case 'KS': if (p) { this.ks = +p; return; } return this.reply(`KS${String(this.ks).padStart(3, '0')};`);
      case 'KM':
        if (p.length === 1) { this.reply(`KM${p}${this.keyer[p] ?? ''}};`); return; }
        if (this.textMemory === false) { this.reply('?;'); return; }
        this.keyer[p[0]] = p.slice(1).replace(/\}$/, ''); return;
      case 'KY': {
        const slot = '6789A'.indexOf(p) + 1;
        if (slot && this.bkin) {
          // The radio's keyer transmits for the length of the message (about 0.4 s a character here); a TX0 meanwhile
          // cuts it short, as on the real radio.
          const text = this.keyer[String(slot)] ?? '';
          this.played.push(text);
          (globalThis as { __simPlayed?: string[] }).__simPlayed = [...this.played];
          this.tx = 1; this.keyerOn = true;
          setTimeout(() => { if (this.keyerOn) { this.keyerOn = false; this.tx = 0; } }, Math.max(1500, text.length * 400));
        }
        return;
      }
      case 'BI': if (p === '') this.reply(`BI${this.bkin ? 1 : 0};`); else this.bkin = p === '1'; return;
      case 'AC': return;
      case 'BS': return;
      case 'SM': {
        const v = Math.round(60 + 50 * Math.sin(Date.now() / 700) + Math.random() * 30);
        return this.reply(`SM0${String(Math.max(0, v)).padStart(3, '0')};`);
      }
      case 'RM': {
        const v = p === '5' ? Math.round(this.pc * 2.2) : p === '8' ? 189 : 40; // 189 ≈ 13.6 V
        return this.reply(`RM${p}${String(Math.min(255, v)).padStart(3, '0')}000;`);
      }
      default: return this.reply('?;');
    }
  }
}
