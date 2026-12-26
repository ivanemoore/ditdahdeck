// Icom CI-V framing, used by the Xiegu G90 (and many Icom/Xiegu radios).
// Frame: FE FE <to> <from> <cmd> [sub] [data…] FD.  Radio answers FB (OK) or FA (NG) to set commands.
import type { Transport } from './types';
import { CmdQueue } from './cmdqueue';

export const CONTROLLER = 0xe0;
export const ACK = 0xfb;
export const NAK = 0xfa;

export interface CivFrame { to: number; from: number; cmd: number; data: number[] }

/** Frequency in Hz ↔ 5-byte BCD, least significant byte first (Icom order). */
export function freqToBcd(hz: number): number[] {
  const s = String(Math.round(hz)).padStart(10, '0');
  const out: number[] = [];
  for (let i = 8; i >= 0; i -= 2) out.push((Number(s[i]) << 4) | Number(s[i + 1]));
  return out;
}
export function bcdToFreq(b: number[]): number {
  let hz = 0;
  for (let i = b.length - 1; i >= 0; i--) hz = hz * 100 + (b[i] >> 4) * 10 + (b[i] & 0x0f);
  return hz;
}
/** Big-endian BCD (used by levels/meters, e.g. 0x01 0x20 = 120). */
export const bcdToNum = (b: number[]) => b.reduce((n, x) => n * 100 + (x >> 4) * 10 + (x & 0x0f), 0);
export const numToBcd2 = (n: number) => { const s = String(Math.max(0, Math.min(9999, Math.round(n)))).padStart(4, '0'); return [(Number(s[0]) << 4) | Number(s[1]), (Number(s[2]) << 4) | Number(s[3])]; };

type Pending = { match: (f: CivFrame) => boolean; resolve: (f: CivFrame) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

export class CivLink {
  private buf: number[] = [];
  private pending: Pending | null = null;
  private queue = new CmdQueue();
  onFrame: ((f: CivFrame) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx', text: string) => void) | null = null;
  timeoutMs = 400;

  constructor(private t: Transport, public radioAddr: number) {
    t.onData = (chunk) => this.feed(chunk);
  }

  private feed(chunk: Uint8Array) {
    for (const b of chunk) this.buf.push(b);
    for (;;) {
      const start = this.buf.findIndex((b, i) => b === 0xfe && this.buf[i + 1] === 0xfe);
      if (start < 0) { if (this.buf.length > 64) this.buf = []; return; }
      if (start > 0) this.buf.splice(0, start);
      let s = 2;
      while (this.buf[s] === 0xfe) s++; // tolerate extra preamble bytes
      const end = this.buf.indexOf(0xfd, s);
      if (end < 0) return;
      const body = this.buf.slice(s, end);
      this.buf.splice(0, end + 1);
      if (body.length < 3) continue;
      const f: CivFrame = { to: body[0], from: body[1], cmd: body[2], data: body.slice(3) };
      this.onLog?.('rx', hex([0xfe, 0xfe, ...body, 0xfd]));
      if (f.to !== CONTROLLER && f.to !== 0x00) continue; // our own echo on single-wire buses
      this.onFrame?.(f);
      const p = this.pending;
      if (p && p.match(f)) { this.pending = null; clearTimeout(p.timer); p.resolve(f); }
    }
  }

  /** One command at a time; `urgent` (PTT and the like) goes ahead of waiting reads. */
  private exclusive<T>(fn: () => Promise<T>, urgent = false): Promise<T> {
    return this.queue.run(fn, urgent);
  }

  /** Send a command and wait for a reply that `match` accepts (or ACK/NAK for set commands). */
  request(cmd: number, payload: number[] = [], match?: (f: CivFrame) => boolean, urgent = false): Promise<CivFrame> {
    return this.exclusive(() => new Promise<CivFrame>((resolve, reject) => {
      const bytes = [0xfe, 0xfe, this.radioAddr, CONTROLLER, cmd, ...payload, 0xfd];
      const m = match ?? ((f: CivFrame) => f.from === this.radioAddr && (f.cmd === cmd || f.cmd === ACK || f.cmd === NAK));
      const timer = setTimeout(() => { if (this.pending?.timer === timer) this.pending = null; reject(new Error(`No answer to CI-V ${hex([cmd, ...payload])}`)); }, this.timeoutMs);
      this.pending = { match: m, resolve, reject, timer };
      this.onLog?.('tx', hex(bytes));
      this.t.write(new Uint8Array(bytes)).catch((e) => { clearTimeout(timer); this.pending = null; reject(e); });
    }), urgent);
  }

  /** Set command: resolves on ACK, rejects on NAK. */
  async set(cmd: number, payload: number[] = [], urgent = false): Promise<void> {
    const f = await this.request(cmd, payload, (fr) => fr.from === this.radioAddr && (fr.cmd === ACK || fr.cmd === NAK), urgent);
    if (f.cmd === NAK) throw new Error(`Radio refused CI-V ${hex([cmd, ...payload])}`);
  }

  /** Read command with optional sub-command; resolves with the data after the echoed cmd/sub. */
  async read(cmd: number, sub?: number): Promise<number[]> {
    const payload = sub === undefined ? [] : [sub];
    const f = await this.request(cmd, payload, (fr) => fr.from === this.radioAddr && (fr.cmd === NAK || (fr.cmd === cmd && (sub === undefined || fr.data[0] === sub))));
    if (f.cmd === NAK) throw new Error(`Radio doesn't support CI-V ${hex([cmd, ...payload])}`);
    return sub === undefined ? f.data : f.data.slice(1);
  }
}

export const hex = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');

/** Icom's Vd (supply voltage) meter, command 15 15: 0 = 0 V, 13 = 10 V, 241 = 16 V. */
export function civVolts(raw: number): number {
  return Math.round((raw <= 13 ? (raw / 13) * 10 : 10 + ((raw - 13) / 228) * 6) * 10) / 10;
}
