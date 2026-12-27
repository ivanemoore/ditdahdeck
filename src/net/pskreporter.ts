// PSK Reporter: report the stations we decode (IPFIX over UDP), and ask who has heard us.
// Upload format follows pskreporter.info/pskdev.html: an options template for the receiver, a template for
// senders, then data records. Enterprise number 30351.
import { gridToLatLon } from '../geo';

const ENT = [0x00, 0x00, 0x76, 0x8f];
const VAR = [0xff, 0xff];

/** Receiver options template (ID 0x9992): receiverCallsign, receiverLocator, decodingSoftware, antennaInformation. */
const RX_TEMPLATE = [
  0x00, 0x03, 0x00, 0x2c, 0x99, 0x92, 0x00, 0x04, 0x00, 0x00,
  0x80, 0x02, ...VAR, ...ENT,
  0x80, 0x04, ...VAR, ...ENT,
  0x80, 0x08, ...VAR, ...ENT,
  0x80, 0x09, ...VAR, ...ENT,
  0x00, 0x00,
];
/** Sender template (ID 0x9993): senderCallsign, frequency, sNR, mode, senderLocator, informationSource, flowStartSeconds. */
const TX_TEMPLATE = [
  0x00, 0x02, 0x00, 0x3c, 0x99, 0x93, 0x00, 0x07,
  0x80, 0x01, ...VAR, ...ENT,
  0x80, 0x05, 0x00, 0x04, ...ENT,
  0x80, 0x06, 0x00, 0x01, ...ENT,
  0x80, 0x0a, ...VAR, ...ENT,
  0x80, 0x03, ...VAR, ...ENT,
  0x80, 0x0b, 0x00, 0x01, ...ENT,
  0x00, 0x96, 0x00, 0x04,
];

export interface Reception { call: string; grid?: string; freqHz: number; snr: number; mode: string; time: number }

const str = (s: string) => { const b = new TextEncoder().encode(s.slice(0, 254)); return [b.length, ...b]; };
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const pad4 = (a: number[]) => { while (a.length % 4) a.push(0); return a; };

export function buildPacket(me: { call: string; grid: string; software: string; antenna?: string }, recs: Reception[], seq: number, id: number): Uint8Array {
  const rx = pad4([...str(me.call.toUpperCase()), ...str(me.grid), ...str(me.software), ...str(me.antenna ?? '')]);
  const rxSet = [0x99, 0x92, ...((n) => [(n >> 8) & 255, n & 255])(rx.length + 4), ...rx];
  const body: number[] = [];
  for (const r of recs) {
    body.push(...str(r.call), ...u32(Math.round(r.freqHz)), (Math.max(-128, Math.min(127, Math.round(r.snr))) + 256) % 256,
      ...str(r.mode), ...str(r.grid ?? ''), 1, ...u32(Math.floor(r.time / 1000)));
  }
  pad4(body);
  const txSet = recs.length ? [0x99, 0x93, ...((n) => [(n >> 8) & 255, n & 255])(body.length + 4), ...body] : [];
  const payload = [...RX_TEMPLATE, ...TX_TEMPLATE, ...rxSet, ...txSet];
  const len = 16 + payload.length;
  const header = [0x00, 0x0a, (len >> 8) & 255, len & 255, ...u32(Math.floor(Date.now() / 1000)), ...u32(seq), ...u32(id)];
  return new Uint8Array([...header, ...payload]);
}

/**
 * Collects decodes and sends them every 5 minutes (PSK Reporter's rule), each callsign at most once per batch.
 * Sending needs UDP, so it works in the Mac and Android apps only.
 */
export class PskReporter {
  private pending = new Map<string, Reception>();
  private seq = 0;
  private id = Math.floor(Math.random() * 0xffffffff);
  private timer: ReturnType<typeof setInterval> | null = null;
  sent = 0;
  lastError = '';
  constructor(private send: (data: Uint8Array) => Promise<void>, private me: () => { call: string; grid: string; software: string; enabled: boolean }) {}
  add(r: Reception) {
    if (!this.me().enabled || !r.call || r.call.startsWith('<')) return;
    if (!this.pending.has(r.call)) this.pending.set(r.call, r);
    if (!this.timer) this.timer = setInterval(() => void this.flush(), 5 * 60_000);
  }
  async flush() {
    const me = this.me();
    if (!me.enabled || !me.call || !me.grid || !this.pending.size) return;
    const all = [...this.pending.values()];
    this.pending.clear();
    // Keep packets well under typical MTU: ~40 records each.
    for (let i = 0; i < all.length; i += 40) {
      try { await this.send(buildPacket(me, all.slice(i, i + 40), this.seq++, this.id)); this.sent += Math.min(40, all.length - i); this.lastError = ''; }
      catch (e) { this.lastError = (e as Error).message; }
    }
  }
}

export interface HeardBy { call: string; grid: string; lat: number; lon: number; snr: number | null; freqHz: number; mode: string; time: number; source: 'PSK' | 'RBN' }

/** Who heard `call` recently, from PSK Reporter's query API (XML). Asks for at most the last 30 minutes. */
export function parsePskReports(xml: string): HeardBy[] {
  const out: HeardBy[] = [];
  for (const m of xml.matchAll(/<receptionReport\b([^>]*)\/?>/g)) {
    const a: Record<string, string> = {};
    for (const kv of m[1].matchAll(/(\w+)="([^"]*)"/g)) a[kv[1]] = kv[2];
    const grid = a.receiverLocator ?? '';
    const ll = grid ? gridToLatLon(grid) : null;
    if (!ll) continue;
    out.push({ call: a.receiverCallsign ?? '?', grid, lat: ll[0], lon: ll[1], snr: a.sNR !== undefined ? Number(a.sNR) : null,
      freqHz: Number(a.frequency ?? 0), mode: a.mode ?? '', time: Number(a.flowStartSeconds ?? 0) * 1000, source: 'PSK' });
  }
  return out;
}

/** RBN skimmer spots of `call` via Spothole (CW/RTTY and FT8 skimmers). */
export function parseRbnSpots(data: unknown, call: string): HeardBy[] {
  const base = call.toUpperCase();
  const out: HeardBy[] = [];
  if (!Array.isArray(data)) return out;
  for (const s of data as Record<string, unknown>[]) {
    const dx = String(s.dx_call ?? '').toUpperCase();
    if (dx !== base && !dx.startsWith(`${base}/`) && !dx.endsWith(`/${base}`)) continue;
    if (typeof s.de_latitude !== 'number' || typeof s.de_longitude !== 'number') continue;
    const snr = /(-?\d+)\s*dB/i.exec(String(s.comment ?? ''));
    out.push({ call: String(s.de_call ?? '?'), grid: String(s.de_grid ?? ''), lat: s.de_latitude, lon: s.de_longitude,
      snr: snr ? Number(snr[1]) : null, freqHz: Number(s.freq ?? 0), mode: String(s.mode ?? ''), time: Number(s.time ?? 0) * 1000, source: 'RBN' });
  }
  return out;
}
