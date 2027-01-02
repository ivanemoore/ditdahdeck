// Quansheng UV-K5 with KD8CEC's CEC firmware (v0.3Q to 0.3V): FT8 on 2 m and 70 cm (and 10 m / 6 m where the radio
// gets out at all). The radio makes the FT8 signal itself from the tone numbers, the way DDS-chip beacons do: it
// can't transmit SSB, so audio isn't the way in. DitDahDeck talks to it directly, in place of UV-K5 DigiManager, over
// the radio's serial line (the programming cable or an AIOC, whose USB sound card brings the receive audio in).
//
// The firmware's protocol (phdlee/uvk5cec, cecdigital.c and ceccommon.c, Apache-2.0): in its FT8 screen (long-press
// MENU, with DIG.M on) the serial line runs at 57600 baud, and every message is a 16-byte header
//   STX 59 57 58 73 · command · length (2 bytes, low first) · data 1–5 · ETX 95 75 85 37
// followed by `length` bytes of payload:
//   0x31 mode (data 5: 0 = FT8)          0x32 frequency (data 1–4: in 10 Hz steps, low byte first)
//   0x35 FT8: data 1–2 the audio offset in 10 Hz steps (high byte first), data 5 the mode, payload the 79 tones (0–7):
//        the radio transmits them at once (12.64 s) and goes back to receive; it can't be stopped partway.
//   0x21 command: data 1 = 0x01 asks which mode it's in; the radio answers 0x21 with data 1 = 0x02 and data 2 = 2
//        (FT8 screen) or 1 (digital mode, not the FT8 screen). It also sends its key presses (data 1 = 200 + key).
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type Transport } from './types';

const STX = [0x59, 0x57, 0x58, 0x73];
const ETX = [0x95, 0x75, 0x85, 0x37];
export const CEC_FT8_MS = 79 * 160;

/** One message to the radio: the 16-byte header, then the payload. */
export function cecPacket(cmd: number, data: number[], payload: ArrayLike<number> = []): Uint8Array {
  const out = new Uint8Array(16 + payload.length);
  out.set(STX, 0);
  out[4] = cmd;
  out[5] = payload.length & 0xff; out[6] = (payload.length >> 8) & 0xff;
  for (let i = 0; i < 5; i++) out[7 + i] = (data[i] ?? 0) & 0xff;
  out.set(ETX, 12);
  for (let i = 0; i < payload.length; i++) out[16 + i] = payload[i] & 0xff;
  return out;
}
/** Set the frequency (the dial frequency, as for USB). */
export const cecFreq = (hz: number) => { const u = Math.round(hz / 10); return cecPacket(0x32, [u, u >> 8, u >> 16, u >>> 24]); };
/** FT8 mode. */
export const cecModeFt8 = () => cecPacket(0x31, [0, 0, 0, 0, 0]);
/** Which mode the radio is in. */
export const cecAskMode = () => cecPacket(0x21, [0x01]);
/** Send one FT8 transmission: the 79 tones at this audio offset. */
export function cecFt8(tones: number[], audioHz: number): Uint8Array {
  if (tones.length !== 79 || tones.some((t) => t < 0 || t > 7)) throw new Error('FT8 needs 79 tones of 0–7');
  const sub = Math.max(0, Math.min(0xffff, Math.round(audioHz / 10)));
  return cecPacket(0x35, [sub >> 8, sub, 0, 0, 0], tones);
}

/** Split what the radio sends into its 16-byte messages (command, data 1, data 2); partial ones wait for more. */
export class CecReader {
  private buf: number[] = [];
  push(chunk: Uint8Array): { cmd: number; d1: number; d2: number }[] {
    for (const b of chunk) this.buf.push(b);
    const out: { cmd: number; d1: number; d2: number }[] = [];
    for (;;) {
      const s = this.buf.findIndex((_, i) => STX.every((v, k) => this.buf[i + k] === v));
      if (s < 0) { this.buf = this.buf.slice(-3); break; }
      if (this.buf.length < s + 16) { this.buf = this.buf.slice(s); break; }
      const h = this.buf.slice(s, s + 16);
      if (ETX.every((v, k) => h[12 + k] === v)) out.push({ cmd: h[4], d1: h[7], d2: h[8] });
      this.buf = this.buf.slice(s + 16);
    }
    return out;
  }
}

export interface UvK5Options {
  /** Where it was last, to start there (its VFO isn't read over this line). */
  freqHz?: number;
  remember?: (hz: number) => void;
}

export class UvK5Cec implements Radio {
  readonly caps: RadioCapabilities = { modes: ['USB'], maxPowerW: 5, minPowerW: 0, hasTuner: false, hasCwTextSend: false, bands: ['10', '6', '2', '70c'] };
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private reader = new CecReader();
  private modeWait: ((m: number) => void) | null = null;
  private txUntil = 0;
  private txTimer: ReturnType<typeof setTimeout> | null = null;
  private powerNoted = false;

  constructor(private transport: Transport, private opts: UvK5Options = {}) {
    transport.onData = (c) => this.onData(c);
    transport.onClose = () => { this.update({ connected: false, tx: false }); this.onLog?.('err', 'Radio disconnected'); };
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private send(b: Uint8Array, what: string) { this.onLog?.('tx', what); return this.transport.write(b); }

  private onData(c: Uint8Array) {
    for (const m of this.reader.push(c)) {
      if (m.cmd !== 0x21) continue;
      if (m.d1 === 0x02) { this.modeWait?.(m.d2); this.modeWait = null; }
      else if (m.d1 === 0xb1) this.onLog?.('rx', m.d2 ? 'The radio opened its digital mode' : 'The radio left its digital mode');
      else if (m.d1 >= 200) this.onLog?.('rx', `Key ${m.d1 - 200} on the radio`);
    }
  }

  /** Which mode the radio says it's in: 2 = its FT8 screen, 1 = digital mode but not that screen, null = no answer. */
  async askMode(ms = 1500): Promise<number | null> {
    const got = new Promise<number | null>((res) => { this.modeWait = res; setTimeout(() => { if (this.modeWait === res) { this.modeWait = null; res(null); } }, ms); });
    await this.send(cecAskMode(), 'Ask the mode');
    return got;
  }

  async connect(): Promise<void> {
    await this.transport.open();
    const freqHz = this.opts.freqHz || 144_174_000;
    this.update({ connected: true, model: 'UV-K5 (CEC)', mode: 'USB', freqHz, powerW: 5 });
    const m = await this.askMode();
    if (m === 2) this.onLog?.('info', 'UV-K5 is in its FT8 screen');
    else this.onLog?.('err', m === 1
      ? 'The UV-K5 is in digital mode but not its FT8 screen: long-press MENU on the radio to open it'
      : 'No answer from the UV-K5: turn DIG.M on in its menu, then long-press MENU to open its FT8 screen (CEC firmware 0.3Q or later)');
    await this.send(cecModeFt8(), 'FT8 mode');
    await this.setFrequency(freqHz);
  }
  async disconnect(): Promise<void> {
    if (this.txTimer) clearTimeout(this.txTimer);
    await this.transport.close().catch(() => undefined);
    this.update({ connected: false, tx: false });
  }
  async setFrequency(hz: number): Promise<void> {
    await this.send(cecFreq(hz), `Frequency ${(hz / 1e6).toFixed(4)} MHz`);
    this.update({ freqHz: Math.round(hz / 10) * 10 });
    this.opts.remember?.(this.state.freqHz);
  }
  /** It receives USB (DSB) in its FT8 screen; there's nothing else to choose over this line. */
  async setMode(m: Mode): Promise<void> { this.update({ mode: m === 'DATA-U' ? 'USB' : m }); }
  /** The radio keys itself for each FT8 transmission; it can't be keyed from the computer. */
  async setPtt(on: boolean): Promise<void> {
    if (on) throw new Error('The UV-K5 keys itself for FT8: it can\'t be keyed from the computer (no Test TX or tune)');
    this.update({ tx: false });
  }
  /** Power is the radio's own setting (its channel's power level). */
  async setPower(w: number): Promise<void> {
    if (!this.powerNoted) { this.powerNoted = true; this.onLog?.('info', 'Set the UV-K5\'s power on the radio (Low / Mid / High): it isn\'t set over this line'); }
    this.update({ powerW: w });
  }
  async selectVfo(v: 'A' | 'B'): Promise<void> { this.update({ vfo: v }); }
  async swapVfo(): Promise<void> { /* its other VFO isn't reachable over this line */ }
  async tune(): Promise<void> { throw new Error('The UV-K5 has no tuner'); }

  /** One FT8 transmission (the radio sends it at once: call at the start of the slot). */
  async sendFt8Tones(tones: number[], audioHz: number): Promise<void> {
    if (Date.now() < this.txUntil) throw new Error('The UV-K5 is still sending the last transmission');
    await this.send(cecFt8(tones, audioHz), `FT8 at ${Math.round(audioHz)} Hz`);
    this.txUntil = Date.now() + CEC_FT8_MS;
    this.update({ tx: true });
    if (this.txTimer) clearTimeout(this.txTimer);
    this.txTimer = setTimeout(() => { this.txTimer = null; this.update({ tx: false }); }, CEC_FT8_MS + 200);
  }
  /** Still sending (it can't be stopped partway). */
  get sending() { return Date.now() < this.txUntil; }
}
