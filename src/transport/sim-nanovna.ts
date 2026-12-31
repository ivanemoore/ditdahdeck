// A pretend NanoVNA on a pretend antenna (an end-fed half-wave for 40–10 m), speaking the NanoVNA console. For Demo
// mode and the tests. `scan` can be switched off to act like an older firmware.
import type { Transport } from '../radio/types';

/** The pretend antenna's S11 at f: resonances near 7.1, 14.2, 21.3 and 28.4 MHz. */
export function simAntennaS11(hz: number): [number, number] {
  const f0s = [7.1e6, 14.2e6, 21.3e6, 28.4e6], q = [12, 18, 22, 25], r0 = [48, 55, 62, 70];
  let k = 0; for (let i = 1; i < f0s.length; i++) if (Math.abs(hz - f0s[i]) < Math.abs(hz - f0s[k])) k = i;
  const r = r0[k], x = q[k] * r * (hz / f0s[k] - f0s[k] / hz);
  // Γ = (Z − 50) / (Z + 50)
  const nr = r - 50, ni = x, dr = r + 50, di = x, den = dr * dr + di * di;
  return [(nr * dr + ni * di) / den, (ni * dr - nr * di) / den];
}

export class SimNanoVnaTransport implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  label = 'Simulated NanoVNA-H4';
  /** Commands it was sent (tests). */
  log: string[] = [];
  private enc = new TextEncoder(); private dec = new TextDecoder(); private buf = ''; private open_ = false;
  private sweep: [number, number, number] = [50e3, 900e6, 101];
  constructor(private o: { noScan?: boolean; board?: string } = {}) {}
  async open() { this.open_ = true; }
  async close() { this.open_ = false; }
  private say(s: string) { setTimeout(() => { if (this.open_) this.onData?.(this.enc.encode(s)); }, 2); }
  private freqs() { const [a, b, n] = this.sweep; return Array.from({ length: n }, (_, i) => Math.round(a + ((b - a) * i) / (n - 1))); }
  async write(data: Uint8Array) {
    if (!this.open_) throw new Error('closed');
    this.buf += this.dec.decode(data);
    let i: number;
    while ((i = this.buf.indexOf('\r')) >= 0) {
      const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
      this.log.push(line);
      const [c, ...a] = line.split(/\s+/);
      let out = '';
      if (c === 'version') out = '1.2.20\r\n';
      else if (c === 'info') out = `Board: ${this.o.board ?? 'NanoVNA-H 4'}\r\nDipStick test\r\n`;
      else if (c === 'scan' && !this.o.noScan) { this.sweep = [+a[0], +a[1], +a[2]]; out = this.freqs().map((f) => { const [re, im] = simAntennaS11(f); return `${f} ${re.toFixed(6)} ${im.toFixed(6)}\r\n`; }).join(''); }
      else if (c === 'sweep') { this.sweep = [+a[0], +a[1], +(a[2] ?? 101)]; }
      else if (c === 'frequencies') out = this.freqs().map((f) => `${f}\r\n`).join('');
      else if (c === 'data') out = this.freqs().map((f) => { const [re, im] = simAntennaS11(f); return `${re.toFixed(6)} ${im.toFixed(6)}\r\n`; }).join('');
      else if (c) out = `${c}?\r\n`;
      this.say(`${line}\r\n${out}ch> `);
    }
  }
}
