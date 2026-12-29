// Shared plumbing for Yaesu "new CAT" ASCII radios (FT-710, FTDX10, FT-991A, FTDX101...).
// Commands look like "FA014074000;"  — two letters, parameters, ';' terminator.
import type { Transport } from './types';
import { CmdQueue } from './cmdqueue';

type Pending = {
  prefix: string;
  /** The command it answers (named when the radio rejects it with "?;"). */
  cmd: string;
  resolve: (answer: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export class YaesuAsciiLink {
  private rx = '';
  private pending: Pending | null = null;
  private queue = new CmdQueue();
  private enc = new TextEncoder();
  private dec = new TextDecoder('ascii');
  onAnswer: ((answer: string) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'err', text: string) => void) | null = null;
  timeoutMs = 500;

  constructor(private t: Transport) {
    t.onData = (chunk) => this.feed(chunk);
  }

  private feed(chunk: Uint8Array) {
    this.rx += this.dec.decode(chunk, { stream: true });
    let i: number;
    while ((i = this.rx.indexOf(';')) >= 0) {
      const msg = this.rx.slice(0, i + 1).replace(/[\r\n\0]/g, '');
      this.rx = this.rx.slice(i + 1);
      if (msg.length) this.handle(msg);
    }
    if (this.rx.length > 512) this.rx = ''; // garbage guard
  }

  private handle(msg: string) {
    this.onLog?.('rx', msg);
    const p = this.pending;
    if (msg === '?;') {
      if (p) { this.pending = null; clearTimeout(p.timer); p.reject(new Error(`Radio rejected ${p.cmd}`)); }
      return;
    }
    this.onAnswer?.(msg);
    if (p && msg.startsWith(p.prefix)) {
      this.pending = null;
      clearTimeout(p.timer);
      p.resolve(msg);
    }
  }

  /** Serialise everything so a query's answer can't be confused with another; `urgent` goes ahead of waiting reads. */
  private exclusive<T>(fn: () => Promise<T>, urgent = false): Promise<T> {
    return this.queue.run(fn, urgent);
  }

  /** Send a set command (no answer expected). `urgent`: PTT and the like, ahead of waiting reads. */
  send(cmd: string, urgent = false): Promise<void> {
    return this.exclusive(async () => {
      this.onLog?.('tx', cmd);
      await this.t.write(this.enc.encode(cmd));
    }, urgent);
  }

  /** Send a read command and wait for the answer starting with `prefix`. */
  query(cmd: string, prefix = cmd.slice(0, 2), urgent = false): Promise<string> {
    return this.exclusive(
      () =>
        new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => {
            if (this.pending?.timer === timer) this.pending = null;
            reject(new Error(`No answer to ${cmd}`));
          }, this.timeoutMs);
          this.pending = { prefix, resolve, reject, timer, cmd };
          this.onLog?.('tx', cmd);
          this.t.write(this.enc.encode(cmd)).catch((e) => {
            clearTimeout(timer);
            this.pending = null;
            reject(e);
          });
        }),
      urgent,
    );
  }
}
