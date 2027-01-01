// A pretend rotctld for the demo and the tests (host "sim"): turns at 6° a second toward the set azimuth.
import type { Transport } from '../radio/types';

export class SimRotctld implements Transport {
  onData: ((chunk: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  readonly label = 'sim:4533';
  az = 0;
  target = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  async open() {
    this.timer = setInterval(() => { const d = this.target - this.az; if (Math.abs(d) <= 3) this.az = this.target; else this.az += Math.sign(d) * 3; }, 500);
    (globalThis as { __simRot?: SimRotctld }).__simRot = this;
  }
  async close() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  private say(s: string) { setTimeout(() => this.onData?.(new TextEncoder().encode(s)), 5); }
  async write(data: Uint8Array) {
    for (const line of new TextDecoder().decode(data).split('\n').map((l) => l.trim()).filter(Boolean)) {
      if (line === 'p') this.say(`${this.az.toFixed(6)}\n0.000000\n`);
      else if (line.startsWith('P ')) { const v = Number(line.split(/\s+/)[1]); if (v >= 0 && v <= 360) { this.target = Math.round(v); this.say('RPRT 0\n'); } else this.say('RPRT -1\n'); }
      else if (line === 'S') { this.target = Math.round(this.az); this.say('RPRT 0\n'); }
      else this.say('RPRT -4\n');
    }
  }
}
