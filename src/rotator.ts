// Rotator control (Jan 2027): point a beam at a station, a grid or a bearing. Two ways in:
//  - Hamlib's rotctld over TCP (default port 4533): every rotator Hamlib supports (Yaesu, SPID, Green Heron, the
//    ERC, PstRotator's Hamlib emulation…), on this computer or one by the tower. `p` reads "az\nel", `P az el` turns,
//    `S` stops; a set answers "RPRT 0".
//  - Yaesu GS-232A/B over a serial port (9600 8N1), which many controllers and interfaces copy: `C` reads the azimuth
//    ("AZ=123" on the B, "+0123" on the A), `Mnnn` turns, `S` stops; lines end with CR.
// No DOM here: the UI is in ui/rotatorui.ts.
import { bearing, gridToLatLon } from './geo';
import type { Transport } from './radio/types';

export type RotatorKind = 'none' | 'rotctld' | 'gs232';
export interface RotatorSettings { kind: RotatorKind; host: string; port: number; /** Point the beam when a spot is clicked. */ follow?: boolean }
export const defaultRotator = (): RotatorSettings => ({ kind: 'none', host: 'localhost', port: 4533 });

export interface Rotator {
  readonly label: string;
  /** The azimuth now (degrees, 0–360 or a little past on 450° rotators), or null if it didn't say. */
  azimuth(): Promise<number | null>;
  /** Start turning to `az` (0–360). Resolves when the controller has taken the command, not when it gets there. */
  turnTo(az: number): Promise<void>;
  stop(): Promise<void>;
  close(): Promise<void>;
}

/** 0 ≤ az < 360, whole degrees. */
export const normAz = (az: number) => Math.round(((az % 360) + 360) % 360) % 360;
/** How far apart two headings are, the short way round (0–180). */
export const azGap = (a: number, b: number) => { const d = Math.abs(normAz(a) - normAz(b)); return Math.min(d, 360 - d); };
/** The long-path bearing. */
export const longPath = (az: number) => normAz(az + 180);

/** The bearing from my grid to a place (lat/lon, or a grid), short path or long; null if either is unknown. */
export function beamTo(myGrid: string, to: [number, number] | string, long = false): number | null {
  const a = gridToLatLon(myGrid);
  const b = typeof to === 'string' ? gridToLatLon(to) : to;
  if (!a || !b) return null;
  const s = normAz(bearing(a, b));
  return long ? longPath(s) : s;
}

/** GS-232 azimuth reply: "AZ=123" (GS-232B), "+0123" (GS-232A), also "AZ=123  EL=045". Null if it isn't one. */
export function parseGs232(line: string): number | null {
  const m = /AZ\s*=\s*(\d{1,3})/i.exec(line) ?? /^\s*\+?(\d{3,4})\b/.exec(line);
  return m ? Number(m[1]) : null;
}
/** The GS-232 command to turn to `az`: three digits. */
export const gs232Turn = (az: number) => `M${String(normAz(az)).padStart(3, '0')}`;

/** Line-based request/answer over a transport (one at a time). */
class Lines {
  private buf = '';
  private lines: string[] = [];
  private wake: (() => void) | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private t: Transport, private eol: RegExp) {
    t.onData = (chunk) => {
      this.buf += new TextDecoder().decode(chunk);
      const parts = this.buf.split(this.eol);
      this.buf = parts.pop() ?? '';
      for (const p of parts) if (p.trim()) this.lines.push(p.trim());
      const w = this.wake; this.wake = null; w?.();
    };
  }
  private async next(until: number): Promise<string | null> {
    while (!this.lines.length) {
      const left = until - Date.now();
      if (left <= 0) return null;
      await new Promise<void>((r) => { this.wake = r; setTimeout(r, Math.min(left, 100)); });
    }
    return this.lines.shift()!;
  }
  /** Send `text` + `end`, then read up to `n` lines within `ms` (fewer if they don't come). */
  ask(text: string, end: string, n: number, ms = 1500): Promise<string[]> {
    const run = async () => {
      this.lines = [];
      await this.t.write(new TextEncoder().encode(text + end));
      const out: string[] = [];
      const until = Date.now() + ms;
      while (out.length < n) { const l = await this.next(until); if (l === null) break; out.push(l); }
      return out;
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }
}

export class RotctldRotator implements Rotator {
  private io: Lines;
  constructor(private t: Transport) { this.io = new Lines(t, /\r?\n/); }
  get label() { return `rotctld ${this.t.label}`; }
  async azimuth() {
    const r = await this.io.ask('p', '\n', 2);
    if (r[0]?.startsWith('RPRT')) return null;
    const az = Number(r[0]);
    return Number.isFinite(az) ? az : null;
  }
  async turnTo(az: number) {
    const r = await this.io.ask(`P ${normAz(az).toFixed(1)} 0`, '\n', 1);
    const code = r[0]?.startsWith('RPRT') ? Number(r[0].slice(5)) : 0;
    if (code < 0) throw new Error(`rotctld refused the turn (error ${code})`);
  }
  async stop() { await this.io.ask('S', '\n', 1); }
  async close() { await this.t.close(); }
}

export class Gs232Rotator implements Rotator {
  private io: Lines;
  constructor(private t: Transport) { this.io = new Lines(t, /\r\n?|\n/); }
  get label() { return `GS-232 ${this.t.label}`; }
  async azimuth() { const r = await this.io.ask('C', '\r', 1); return r[0] ? parseGs232(r[0]) : null; }
  async turnTo(az: number) { await this.io.ask(gs232Turn(az), '\r', 0, 300); }
  async stop() { await this.io.ask('S', '\r', 0, 300); }
  async close() { await this.t.close(); }
}
