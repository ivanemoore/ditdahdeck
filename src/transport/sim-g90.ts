// A fake Xiegu G90 speaking CI-V, for Demo mode and tests.
import type { Transport } from '../radio/types';
import { bcdToFreq, bcdToNum, freqToBcd, numToBcd2 } from '../radio/civ';

export class SimG90Transport implements Transport {
  /** Raw Vd meter (15 15) reading to answer with; undefined = not supported (as on a G90). */
  vd: number | undefined = undefined;
  /** CI-V address it answers at (tests). */
  address = 0x70;
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated G90';
  freq = 7_074_000; mode = 0x01; ptt = 0; power = 128; vfo = 0; tuned = 0;
  private buf: number[] = [];
  private open_ = false;
  echo = false; // single-wire bus echo
  sw: Record<number, number> = { 0x02: 1, 0x12: 3, 0x22: 0, 0x44: 0, 0x50: 0 };
  att = 0; af = 128; sql = 0; atu = 0; split = 0; data = 0; pitch = 128; keySpd = 100;
  /** CW text received with command 17, and voice memories played (28). */
  cw: string[] = []; voice: number[] = [];
  /** Test fixture: refuse this many command-17 frames (buffer full). */
  cwBusy = 0;
  /** Pretend to be older firmware without command 0x26. */
  noData26 = false;
  /** Pretend the radio takes U-D / L-D but can't report it (no 0x26 read). */
  noRead26 = false;

  async open() { this.open_ = true; }
  async close() { this.open_ = false; }

  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    if (this.echo) this.send([...data]);
    this.buf.push(...data);
    let e: number;
    while ((e = this.buf.indexOf(0xfd)) >= 0) {
      const frame = this.buf.splice(0, e + 1);
      if (frame[0] !== 0xfe || frame[1] !== 0xfe || frame[2] !== this.address) continue;
      this.exec(frame[4], frame.slice(5, -1));
    }
  }

  private send(bytes: number[]) { setTimeout(() => this.onData?.(new Uint8Array(bytes)), 5); }
  private reply(cmd: number, data: number[]) { this.send([0xfe, 0xfe, 0xe0, this.address, cmd, ...data, 0xfd]); }
  private ack() { this.reply(0xfb, []); }
  private nak() { this.reply(0xfa, []); }

  private exec(cmd: number, d: number[]) {
    switch (cmd) {
      case 0x03: return this.reply(0x03, freqToBcd(this.freq));
      case 0x05: this.freq = bcdToFreq(d); return this.ack();
      case 0x04: return this.reply(0x04, [this.mode, 0x01]);
      case 0x06: this.mode = d[0]; this.data = 0; return this.ack();
      case 0x26:
        if (this.noData26) return this.nak();
        if (d.length >= 4) { this.mode = d[1]; this.data = d[2]; return this.ack(); }
        if (this.noRead26) return this.nak();
        return this.reply(0x26, [0x00, this.mode, this.data, 0x01]);
      case 0x07: if (d[0] === 0xb0) { /* swap */ } else this.vfo = d[0]; return this.ack();
      case 0x16: if (d.length > 1) { this.sw[d[0]] = d[1]; return this.ack(); } if (d[0] === 0x44) return this.reply(0x16, [0x44, 0]); return this.reply(0x16, [d[0], this.sw[d[0]] ?? 0]); // like the G90: COMP always reads off
      case 0x11: if (d.length) { this.att = this.att ? 0 : 1; return this.ack(); } return this.reply(0x11, [this.att ? 0x20 : 0x00]);
      case 0x0f: this.split = d[0] ?? 0; return this.ack();
      case 0x14: if (d[0] === 0x03) { if (d.length > 1) { this.sql = bcdToNum(d.slice(1)); return this.ack(); } return this.reply(0x14, [0x03, ...numToBcd2(this.sql)]); }
        if (d[0] === 0x01) { if (d.length > 1) { this.af = bcdToNum(d.slice(1)); return this.ack(); } return this.reply(0x14, [0x01, ...numToBcd2(this.af)]); }
        if (d[0] === 0x0a) { if (d.length > 1) { this.power = bcdToNum(d.slice(1)); return this.ack(); } return this.reply(0x14, [0x0a, ...numToBcd2(this.power)]); }
        if (d[0] === 0x09) { if (d.length > 1) { this.pitch = bcdToNum(d.slice(1)); return this.ack(); } return this.reply(0x14, [0x09, ...numToBcd2(this.pitch)]); }
        if (d[0] === 0x0c) { if (d.length > 1) { this.keySpd = bcdToNum(d.slice(1)); return this.ack(); } return this.reply(0x14, [0x0c, ...numToBcd2(this.keySpd)]); }
        return this.nak();
      case 0x17:
        if (d[0] === 0xff) return this.ack();
        if (this.cwBusy > 0) { this.cwBusy--; return this.nak(); }
        this.cw.push(String.fromCharCode(...d)); return this.ack();
      case 0x28: this.voice.push(d[1] ?? -1); return this.ack();
      case 0x15: {
        if (d[0] === 0x15) return this.vd === undefined ? this.nak() : this.reply(0x15, [0x15, ...numToBcd2(this.vd)]);
        const v = d[0] === 0x02 ? Math.round(60 + 40 * Math.sin(Date.now() / 600)) : d[0] === 0x11 ? (this.ptt ? this.power : 0) : d[0] === 0x12 ? (this.ptt ? 30 : 0) : 255;
        return this.reply(0x15, [d[0], ...numToBcd2(v)]);
      }
      case 0x1c:
        if (d[0] === 0x00 && d.length > 1) { this.ptt = d[1]; return this.ack(); }
        if (d[0] === 0x01 && d.length > 1 && d[1] !== 0x02) { this.atu = d[1]; return this.ack(); }
        if (d[0] === 0x01 && d.length === 1) return this.reply(0x1c, [0x01, this.atu]);
        if (d[0] === 0x01 && d.length > 1) { this.tuned++; (globalThis as any).__simTunes = this.tuned; return this.ack(); }
        return this.nak();
      default: return this.nak();
    }
  }
}
