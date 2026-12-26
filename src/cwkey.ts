// CW sent by keying a serial line (DTR or RTS) on a second port — e.g. the FT-710's Standard COM port with
// its "PC KEYING" menu set to DTR or RTS. DitDahDeck makes the dots and dashes itself.
import { MORSE } from './sounds';

export type KeyLine = 'dtr' | 'rts';
/** A port whose DTR/RTS lines can be switched. */
export interface KeyPort {
  open(): Promise<void>;
  set(on: boolean): Promise<void>;
  close(): Promise<void>;
  label: string;
}

/** Key-down / key-up durations (ms) for a text: [down, up, down, up, …]. Prosign-safe; unknown characters skipped. */
export function keyPattern(text: string, wpm: number): number[] {
  const dit = 1200 / Math.max(5, Math.min(50, wpm));
  const out: number[] = [];
  const words = text.toUpperCase().replace(/\s+/g, ' ').trim().split(' ');
  words.forEach((w, wi) => {
    const chars = [...w].filter((c) => MORSE[c]);
    chars.forEach((c, ci) => {
      const code = MORSE[c];
      [...code].forEach((el, ei) => {
        out.push(el === '.' ? dit : 3 * dit);
        const last = ei === code.length - 1;
        out.push(!last ? dit : ci < chars.length - 1 ? 3 * dit : wi < words.length - 1 ? 7 * dit : 0);
      });
    });
  });
  if (out.length) out.pop();
  return out;
}

const sleepUntil = (t: number) => new Promise<void>((r) => {
  const tick = () => { const left = t - performance.now(); if (left <= 1) r(); else setTimeout(tick, left > 12 ? left - 8 : 0); };
  tick();
});

/** What sends keyboard CW without the radio's own keyer: a keying line (LineKeyer) or an audio tone (cwtone.ts). */
export interface Keyer { readonly label: string; send(text: string, wpm: number): Promise<void>; hold(ms: number): Promise<void>; stop(): void; close(): Promise<void> }

export class LineKeyer implements Keyer {
  private abort = false;
  private busy: Promise<void> = Promise.resolve();
  constructor(private port: KeyPort) {}
  get label() { return this.port.label; }

  /** Queue text; resolves when it has been sent (or stopped). */
  send(text: string, wpm: number): Promise<void> {
    this.abort = false;
    const run = async () => {
      const pat = keyPattern(text, wpm);
      let t = performance.now() + 20;
      try {
        for (let i = 0; i < pat.length && !this.abort; i++) {
          await sleepUntil(t);
          await this.port.set(i % 2 === 0);
          t += pat[i];
        }
        await sleepUntil(t);
      } finally { await this.port.set(false).catch(() => undefined); }
    };
    this.busy = this.busy.then(run, run);
    return this.busy;
  }
  /** Key down for a while (Test key). */
  async hold(ms: number) {
    try { await this.port.set(true); await new Promise((r) => setTimeout(r, ms)); } finally { await this.port.set(false).catch(() => undefined); }
  }
  stop() { this.abort = true; void this.port.set(false).catch(() => undefined); }
  async close() { this.stop(); await this.port.close().catch(() => undefined); }
}
