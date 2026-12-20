// WSJT-X UDP message protocol (as used by loggers like PoLo, Log4OM, GridTracker).
// Big-endian Qt QDataStream encoding. Reference: WSJT-X Network/NetworkMessage.hpp
export const MAGIC = 0xadbccbda;
export const SCHEMA = 2; // what WSJT-X starts with; widest compatibility

export enum MsgType { Heartbeat = 0, Status = 1, Decode = 2, QsoLogged = 5, Close = 6, LoggedAdif = 12 }

class Writer {
  private buf: number[] = [];
  u8(v: number) { this.buf.push(v & 0xff); return this; }
  bool(v: boolean) { return this.u8(v ? 1 : 0); }
  u32(v: number) { for (let s = 24; s >= 0; s -= 8) this.buf.push((v >>> s) & 0xff); return this; }
  i32(v: number) { return this.u32(v < 0 ? v + 0x1_0000_0000 : v); }
  f64(v: number) { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v); for (let i = 0; i < 8; i++) this.buf.push(b.getUint8(i)); return this; }
  u64(v: number | bigint) {
    const b = BigInt(v);
    for (let s = 56n; s >= 0n; s -= 8n) this.buf.push(Number((b >> s) & 0xffn));
    return this;
  }
  i64(v: number | bigint) { return this.u64(BigInt.asUintN(64, BigInt(v))); }
  utf8(s: string | null) {
    if (s === null) return this.u32(0xffffffff);
    const bytes = new TextEncoder().encode(s);
    this.u32(bytes.length);
    for (const b of bytes) this.buf.push(b);
    return this;
  }
  /** QDateTime in UTC: QDate (qint64 Julian day), QTime (quint32 ms), timespec 1 = UTC */
  dateTime(d: Date) {
    const jd = Math.floor(d.getTime() / 86_400_000) + 2_440_588; // Unix epoch = JD 2440587.5
    const ms = d.getTime() - Math.floor(d.getTime() / 86_400_000) * 86_400_000;
    return this.i64(jd).u32(ms).u8(1);
  }
  header(type: MsgType, id: string) { return this.u32(MAGIC).u32(SCHEMA).u32(type).utf8(id); }
  bytes() { return new Uint8Array(this.buf); }
}

export const heartbeat = (id: string, version: string) =>
  new Writer().header(MsgType.Heartbeat, id).u32(3).utf8(version).utf8('').bytes();

export const close = (id: string) => new Writer().header(MsgType.Close, id).bytes();

export interface StatusInfo {
  dialHz: number; mode: string; dxCall: string; report: string; txMode: string;
  txEnabled: boolean; transmitting: boolean; deCall: string; deGrid: string; dxGrid: string;
  decoding?: boolean; rxDf?: number; txDf?: number;
}
export const status = (id: string, s: StatusInfo) =>
  new Writer().header(MsgType.Status, id)
    .u64(Math.round(s.dialHz)).utf8(s.mode).utf8(s.dxCall).utf8(s.report).utf8(s.txMode)
    .bool(s.txEnabled).bool(s.transmitting).bool(s.decoding ?? false)
    .u32(s.rxDf ?? 0).u32(s.txDf ?? 0)
    .utf8(s.deCall).utf8(s.deGrid).utf8(s.dxGrid)
    .bool(false) // tx watchdog
    .utf8('').bool(false).u8(0) // sub-mode, fast mode, special op mode
    .u32(0xffffffff).u32(0xffffffff) // frequency tolerance, T/R period (not applicable)
    .utf8('DitDahDeck').utf8('')
    .bytes();

export interface DecodeInfo { isNew: boolean; timeMs: number; snr: number; dt: number; df: number; mode: string; message: string }
/** Decode (type 2): what GridTracker and similar tools listen for. Mode is '~' for FT8, '+' for FT4. */
export const decode = (id: string, d: DecodeInfo) =>
  new Writer().header(MsgType.Decode, id)
    .bool(d.isNew).u32(d.timeMs).i32(Math.round(d.snr)).f64(d.dt).u32(Math.max(0, Math.round(d.df)))
    .utf8(d.mode).utf8(d.message).bool(false).bool(false)
    .bytes();

export interface QsoLoggedInfo {
  timeOff: Date; dxCall: string; dxGrid: string; txHz: number; mode: string;
  rstSent: string; rstRcvd: string; txPower: string; comments: string; name: string;
  timeOn: Date; operatorCall: string; myCall: string; myGrid: string;
  exchSent: string; exchRcvd: string; propMode: string;
}
export const qsoLogged = (id: string, q: QsoLoggedInfo) =>
  new Writer().header(MsgType.QsoLogged, id)
    .dateTime(q.timeOff).utf8(q.dxCall).utf8(q.dxGrid).u64(Math.round(q.txHz)).utf8(q.mode)
    .utf8(q.rstSent).utf8(q.rstRcvd).utf8(q.txPower).utf8(q.comments).utf8(q.name)
    .dateTime(q.timeOn).utf8(q.operatorCall).utf8(q.myCall).utf8(q.myGrid)
    .utf8(q.exchSent).utf8(q.exchRcvd).utf8(q.propMode)
    .bytes();

export const loggedAdif = (id: string, adif: string) =>
  new Writer().header(MsgType.LoggedAdif, id).utf8(adif).bytes();

// ---- Minimal reader (used by tests and to sanity-check packets) ----
export class Reader {
  private o = 0;
  private v: DataView;
  constructor(private b: Uint8Array) { this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  u8() { return this.v.getUint8(this.o++); }
  bool() { return this.u8() !== 0; }
  u32() { const x = this.v.getUint32(this.o); this.o += 4; return x; }
  u64() { const x = this.v.getBigUint64(this.o); this.o += 8; return x; }
  i64() { const x = this.v.getBigInt64(this.o); this.o += 8; return x; }
  utf8(): string | null {
    const n = this.u32();
    if (n === 0xffffffff) return null;
    const s = new TextDecoder().decode(this.b.subarray(this.o, this.o + n));
    this.o += n;
    return s;
  }
  dateTime(): Date {
    const jd = Number(this.i64()); const ms = this.u32(); this.u8();
    return new Date((jd - 2_440_588) * 86_400_000 + ms);
  }
  get remaining() { return this.b.length - this.o; }
}
