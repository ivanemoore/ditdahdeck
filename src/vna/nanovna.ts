// NanoVNA over USB: the text console every NanoVNA firmware has (NanoVNA-D on the H4, the NanoVNA-F V2's own, and
// DipStick on both), the same commands NanoVNA-Saver uses. A sweep is `scan <start> <stop> <points> 3` (frequency and
// S11 on each line); a firmware without `scan` gets `sweep`, `frequencies` and `data 0` instead. The device's own
// calibration is used (calibrate on the NanoVNA: DipStick walks you through OPEN, SHORT and LOAD).
import type { Transport } from '../radio/types';

export interface VnaPoint { hz: number; re: number; im: number }
export interface SwrPoint { hz: number; swr: number; r: number; x: number }
export const Z0 = 50;

/** SWR and impedance from S11 (capped at 99: an open or a short). */
export function toSwr(p: VnaPoint): SwrPoint {
  const g = Math.hypot(p.re, p.im);
  const swr = g >= 0.98 ? 99 : Math.min(99, (1 + g) / (1 - g));
  // Z = Z0 (1 + Γ) / (1 − Γ)
  const dr = 1 - p.re, di = -p.im, den = dr * dr + di * di || 1e-12;
  const nr = 1 + p.re, ni = p.im;
  return { hz: p.hz, swr, r: Z0 * ((nr * dr + ni * di) / den), x: Z0 * ((ni * dr - nr * di) / den) };
}

/** Lines of numbers ("14000000 0.12 -0.03") → points. `cols`: frequency + re + im (3) or re + im (2, with `freqs`). */
export function parseScan(text: string, freqs?: number[]): VnaPoint[] {
  const out: VnaPoint[] = [];
  for (const line of text.split(/\r?\n/)) {
    const n = line.trim().split(/\s+/).map(Number);
    if (n.some((x) => !Number.isFinite(x))) continue;
    if (n.length >= 3 && n[0] > 1000) out.push({ hz: n[0], re: n[1], im: n[2] });
    else if (n.length === 2 && freqs && out.length < freqs.length) out.push({ hz: freqs[out.length], re: n[0], im: n[1] });
  }
  return out;
}

/** The lowest SWR, and the range where it's under `limit` (the band an antenna is usable on without a tuner). */
export function bestOf(points: SwrPoint[], limit = 2): { min: SwrPoint; lo?: number; hi?: number } | null {
  if (!points.length) return null;
  const min = points.reduce((a, b) => (b.swr < a.swr ? b : a));
  const i = points.indexOf(min);
  if (min.swr >= limit) return { min };
  let a = i, b = i;
  while (a > 0 && points[a - 1].swr < limit) a--;
  while (b < points.length - 1 && points[b + 1].swr < limit) b++;
  return { min, lo: points[a].hz, hi: points[b].hz };
}

export class NanoVna {
  info = '';
  private buf = '';
  private waiter: ((text: string) => void) | null = null;
  private enc = new TextEncoder();
  private dec = new TextDecoder();
  private hasScan = true;
  constructor(private t: Transport) {}

  async open(): Promise<void> {
    this.t.onData = (d) => { this.buf += this.dec.decode(d, { stream: true }); this.check(); };
    await this.t.open();
    // Wake the console and wait for its prompt.
    await this.cmd('', 2500).catch(() => { throw new Error("The NanoVNA didn't answer. Is it on, with a data USB cable, and not in DFU mode?"); });
    const v = await this.cmd('version', 2000).catch(() => '');
    const i = await this.cmd('info', 2000).catch(() => '');
    const board = /Board:\s*(.+)/i.exec(i)?.[1]?.trim() ?? /NanoVNA[\w\- .]*/i.exec(i)?.[0]?.trim() ?? 'NanoVNA';
    this.info = `${board}${v.trim() ? ` · firmware ${v.trim().split(/\r?\n/)[0]}` : ''}`;
  }
  async close() { this.t.onData = null; await this.t.close().catch(() => undefined); }

  private check() {
    const at = this.buf.indexOf('ch> ');
    if (at < 0 || !this.waiter) return;
    const text = this.buf.slice(0, at); this.buf = this.buf.slice(at + 4);
    const w = this.waiter; this.waiter = null; w(text);
  }
  /** Send a command and get what it printed (the echoed command line taken off). */
  cmd(line: string, timeoutMs = 10_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiter = null; reject(new Error(`No answer to "${line || 'enter'}"`)); }, timeoutMs);
      this.buf = '';
      this.waiter = (text) => { clearTimeout(timer); resolve(text.replace(new RegExp(`^\\s*${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\r?\\n`), '')); };
      void this.t.write(this.enc.encode(`${line}\r`)).catch((e) => { clearTimeout(timer); this.waiter = null; reject(e); });
    });
  }

  /** One sweep (at most 101 points per request, as every firmware takes). */
  async scan(startHz: number, stopHz: number, points = 101): Promise<VnaPoint[]> {
    const a = Math.round(startHz), b = Math.round(stopHz), n = Math.max(11, Math.min(101, points));
    if (this.hasScan) {
      const text = await this.cmd(`scan ${a} ${b} ${n} 3`, 20_000);
      const got = parseScan(text);
      if (got.length >= n * 0.9) return got;
      this.hasScan = false; // an older firmware: the step-by-step way from now on
    }
    await this.cmd(`sweep ${a} ${b} ${n}`, 20_000);
    await new Promise((r) => setTimeout(r, 1500)); // let it sweep once
    const freqs = (await this.cmd('frequencies', 10_000)).split(/\s+/).map(Number).filter((x) => x > 1000);
    const f = freqs.length ? freqs : Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
    return parseScan(await this.cmd('data 0', 10_000), f);
  }

  /** A wide sweep in pieces of 101 points (e.g. 1.8–30 MHz in 4 pieces). */
  async sweep(startHz: number, stopHz: number, pieces = 1, onPiece?: (done: number) => void): Promise<VnaPoint[]> {
    const out: VnaPoint[] = [];
    for (let k = 0; k < pieces; k++) {
      const a = startHz + ((stopHz - startHz) * k) / pieces, b = startHz + ((stopHz - startHz) * (k + 1)) / pieces;
      const part = await this.scan(a, b, 101);
      out.push(...(k ? part.filter((p) => p.hz > out[out.length - 1].hz) : part));
      onPiece?.(k + 1);
    }
    return out;
  }
}
