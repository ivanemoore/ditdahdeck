// A fake FlexRadio speaking the SmartSDR network API (TCP 4992). Used for Demo mode and tests.
import type { Transport } from '../radio/types';

export class SimFlexTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated FLEX-6600';
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private buf = '';
  private open_ = false;
  private subs = new Set<string>();
  freq = 14.074; mode = 'USB'; xmit = 0; rfpower = 50; atu = 0; tuneCarrier = 0; wpm = 0;
  /** Commands it was sent, in order (tests). */
  log: string[] = [];
  cw: string[] = [];
  /** Test fixture: no slice open. */
  noSlice = false;

  async open() {
    this.open_ = true;
    this.say('V1.4.0.0\nH5A1B2C3D\n');
  }
  async close() { this.open_ = false; }
  private say(s: string) { setTimeout(() => { if (this.open_) this.onData?.(this.enc.encode(s)); }, 3); }
  private status(s: string) { this.say(`S5A1B2C3D|${s}\n`); }
  private slice() { if (!this.noSlice) this.status(`slice 0 in_use=1 RF_frequency=${this.freq.toFixed(6)} mode=${this.mode} tx=1 active=1`); }
  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf += this.dec.decode(data);
    let i: number;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1);
      const m = /^C(\d+)\|(.*)$/.exec(line);
      if (!m) continue;
      const [, seq, cmd] = m;
      this.log.push(cmd);
      const ok = (msg = '') => this.say(`R${seq}|0|${msg}\n`);
      const bad = () => this.say(`R${seq}|50000016|\n`);
      let x: RegExpExecArray | null;
      if (cmd.startsWith('sub ')) {
        const what = cmd.split(' ')[1]; this.subs.add(what); ok();
        if (what === 'radio') this.status('radio model=FLEX-6600 callsign=N0CALL');
        if (what === 'slice') this.slice();
        if (what === 'tx') this.status(`transmit rfpower=${this.rfpower} tunepower=10`);
        if (what === 'interlock') this.status('interlock state=READY');
      } else if ((x = /^slice tune 0 ([\d.]+)$/.exec(cmd))) { this.freq = parseFloat(x[1]); ok(); this.slice(); }
      else if ((x = /^slice set 0 mode=(\w+)$/.exec(cmd))) { this.mode = x[1]; ok(); this.slice(); }
      else if ((x = /^xmit ([01])$/.exec(cmd))) { this.xmit = +x[1]; ok(); this.status(`interlock state=${this.xmit ? 'TRANSMITTING' : 'READY'}`); }
      else if ((x = /^transmit set rfpower=(\d+)$/.exec(cmd))) { this.rfpower = +x[1]; ok(); this.status(`transmit rfpower=${this.rfpower}`); }
      else if ((x = /^transmit tune ([01])$/.exec(cmd))) { this.tuneCarrier = +x[1]; ok(); }
      else if (cmd === 'atu start') { this.atu++; ok(); }
      else if ((x = /^cwx wpm (\d+)$/.exec(cmd))) { this.wpm = +x[1]; ok(); }
      else if ((x = /^cwx send "(.*)"$/.exec(cmd))) { this.cw.push(x[1].replace(/\x7f/g, ' ')); ok(); }
      else if (cmd === 'cwx clear') ok();
      else bad();
    }
  }
}
