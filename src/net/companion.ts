// Companion digital-mode apps that send DitDahDeck what they log:
//  - WSJT-X (FT8/FT4/JT65/WSPR/FST4 and the new JTTY keyboard mode in WSJT-X 3.2), and WSJT-X forks, over the
//    WSJT-X UDP protocol: Status (1), QSO Logged (5) and Logged ADIF (12).
//  - JS8Call over its JSON UDP API: LOG.QSO, RIG.FREQ, STATION.STATUS.
import { MAGIC, MsgType } from './wsjtx';
import { adifToQso, parseAdif } from '../log/adif';
import type { Qso } from '../log/qso';

class Reader {
  private dv: DataView; private o = 0;
  constructor(private b: Uint8Array) { this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  get left() { return this.b.length - this.o; }
  u8() { return this.dv.getUint8(this.o++); }
  bool() { return this.u8() !== 0; }
  u32() { const v = this.dv.getUint32(this.o); this.o += 4; return v; }
  u64() { const hi = this.u32(), lo = this.u32(); return hi * 0x1_0000_0000 + lo; }
  i64() { const v = this.dv.getBigInt64(this.o); this.o += 8; return Number(v); }
  f64() { const v = this.dv.getFloat64(this.o); this.o += 8; return v; }
  utf8(): string { const n = this.u32(); if (n === 0xffffffff) return ''; const s = new TextDecoder().decode(this.b.subarray(this.o, this.o + n)); this.o += n; return s; }
  dateTime(): Date { const jd = this.i64(); const ms = this.u32(); const spec = this.u8(); if (spec === 2) this.u32(); return new Date((jd - 2_440_588) * 86_400_000 + ms); }
}

export type CompanionEvent =
  | { kind: 'status'; app: string; dialHz: number; mode: string; dxCall: string; transmitting: boolean }
  | { kind: 'qso'; app: string; qso: Qso }
  | { kind: 'heartbeat'; app: string };

/** Decode one WSJT-X UDP datagram. QSO Logged (5) is ignored in favour of Logged ADIF (12), which carries everything. */
export function parseWsjtx(b: Uint8Array): CompanionEvent | null {
  if (b.length < 16) return null;
  const r = new Reader(b);
  if (r.u32() !== MAGIC) return null;
  r.u32(); // schema
  const type = r.u32();
  const app = r.utf8() || 'WSJT-X';
  try {
    switch (type) {
      case MsgType.Heartbeat: return { kind: 'heartbeat', app };
      case MsgType.Status: {
        const dialHz = r.u64(), mode = r.utf8(), dxCall = r.utf8();
        r.utf8(); r.utf8(); r.bool();
        const transmitting = r.bool();
        return { kind: 'status', app, dialHz, mode, dxCall, transmitting };
      }
      case MsgType.LoggedAdif: {
        const recs = parseAdif(r.utf8());
        const q = recs.length ? adifToQso(recs[0]) : null;
        return q ? { kind: 'qso', app, qso: q } : null;
      }
      default: return null;
    }
  } catch { return null; }
}

/** Decode a JS8Call API message (JSON). */
export function parseJs8(b: Uint8Array): CompanionEvent | null {
  let j: { type?: string; value?: string; params?: Record<string, unknown> };
  try { j = JSON.parse(new TextDecoder().decode(b)); } catch { return null; }
  const p = j.params ?? {};
  const str = (k: string) => (p[k] === undefined || p[k] === null ? '' : String(p[k]));
  if (j.type === 'RIG.FREQ' || j.type === 'STATION.STATUS') {
    return { kind: 'status', app: 'JS8Call', dialHz: Number(p.DIAL ?? p.FREQ ?? 0), mode: 'JS8', dxCall: str('SELECTED'), transmitting: false };
  }
  if (j.type !== 'LOG.QSO') return null;
  const call = str('CALL').toUpperCase();
  if (!call) return null;
  const on = Number(p['UTC.ON'] ?? p.UTC ?? Date.now());
  const sub = str('SUBMODE').toUpperCase();
  const mode = str('MODE').toUpperCase();
  const qso: Qso = {
    id: `js8-${call}-${on}`, timeOn: new Date(Number.isFinite(on) ? on : Date.now()).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    call, freqHz: Number(p.FREQ ?? 0) || Number(p.DIAL ?? 0), mode: mode === 'MFSK' && sub ? sub : mode || 'JS8',
    rstSent: str('RPT.SENT'), rstRcvd: str('RPT.RECVD'), name: str('NAME') || undefined, grid: str('GRID') || undefined,
    comment: str('COMMENTS') || undefined, myCall: str('STATION.CALLSIGN'), myGrid: str('MY.GRID') || undefined,
  };
  return { kind: 'qso', app: 'JS8Call', qso };
}
