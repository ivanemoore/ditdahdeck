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
/** What to do on the radio, shown in the bar under the rig bar until it's in its FT8 screen. */
export const UVK5_GUIDE = {
  setup: '1) Menu → DIG.M → ON, then turn the radio off and on again. 2) Set the VFO to the band you\'ll use (2 m or 70 cm) and to SSB, then on the main screen, long-press MENU: the FT8 screen opens, and DitDahDeck sets its frequency.',
  open: 'Set the VFO to the band you\'ll use and to SSB, then long-press MENU on the main screen to open the FT8 screen (DIG.M is on). DitDahDeck then sets its frequency.',
  reopen: 'The FT8 screen was closed: long-press MENU on the main screen to open it again.',
  band: (b: string) => `Band changed to ${b}: on the radio, leave the FT8 screen, set the VFO to ${b}, and long-press MENU again. The radio transmits through the filter and amplifier of the band its VFO is on, so nothing is sent until then.`,
};
/** The UV-K5's band for a frequency, as its filters and power amplifier see it. */
export function uvk5Band(hz: number): string {
  return hz >= 400e6 ? '70 cm' : hz >= 100e6 ? '2 m' : hz >= 40e6 ? '6 m' : '10 m';
}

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

/** WSPR, stored in one of the radio's three WSPR slots (command 0x38; the radio shows "WSPR SAVED"). The radio
 * sends a slot itself in its stand-alone WSPR mode (Menu → T.WSPR): press 1, 2 or 3 one second after an even minute.
 * Sending WSPR straight from the computer (0x35 with mode 2) doesn't work on v0.3V: before transmitting, its screen
 * redraw loads the stored slots over the buffer the message is in (cecdigital.c: SendDigitalMode → DisplayDigitalMode
 * → ReadWSPRData), and the message can't be placed clear of that, since the firmware drops any message whose header
 * isn't in its first 16 bytes. Layout (cecdigital.c, cmd 0x38; no CRC in the release build): data 1 = the slot (0–2);
 * payload = a 10-byte name (shown on the radio), then the 48 bytes it stores: 58 57, the audio offset in 10 Hz steps
 * (one byte), the 162 symbols (0–3) four to a byte with the lowest bits first, then padding. */
export function cecWsprSave(slot: number, name: string, symbols: number[], audioHz: number): Uint8Array {
  if (symbols.length !== 162 || symbols.some((t) => t < 0 || t > 3)) throw new Error('WSPR needs 162 symbols of 0–3');
  if (slot < 0 || slot > 2) throw new Error('The UV-K5 has WSPR slots 1 to 3');
  const payload = new Array<number>(58).fill(0);
  const nm = name.toUpperCase().replace(/[^ -~]/g, '').slice(0, 9); // nine characters and a 0 to end it
  for (let i = 0; i < nm.length; i++) payload[i] = nm.charCodeAt(i);
  payload[10] = 0x58; payload[11] = 0x57;
  payload[12] = Math.max(0, Math.min(255, Math.round(audioHz / 10)));
  symbols.forEach((v, i) => { payload[13 + (i >> 2)] |= v << ((i & 3) * 2); });
  return cecPacket(0x38, [slot, 0, 0, 0, 0], payload);
}

/** WSPR sent straight from the FT8 screen (0x35, data 5 = 2): the radio transmits at once. K7STY confirmed it keys,
 * but in the v0.3V source its screen redraw loads the stored slots over bytes 0–47 of the buffer first, which would
 * replace the first 128 symbols (see cecWsprSave); whether it decodes is still to be tested. */
export function cecWspr(symbols: number[], audioHz: number): Uint8Array {
  if (symbols.length !== 162 || symbols.some((t) => t < 0 || t > 3)) throw new Error('WSPR needs 162 symbols of 0–3');
  const packed = new Array<number>(41).fill(0);
  symbols.forEach((v, i) => { packed[i >> 2] |= v << ((i & 3) * 2); });
  const sub = Math.max(0, Math.min(0xffff, Math.round(audioHz / 10)));
  return cecPacket(0x35, [sub >> 8, sub, 0, 0, 2], packed);
}
/** A WSPR transmission: 162 symbols of 8192/12000 s. */
export const CEC_WSPR_MS = 162 * 8192 / 12;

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
  /** 10 m and 6 m allowed: the user has an external low-pass / band-pass filter (the radio's own are for 2 m and 70 cm,
   *  and its harmonics there can be louder than the signal). Off unless turned on in Settings → Radio. */
  hfBands?: boolean;
  remember?: (hz: number) => void;
}

export class UvK5Cec implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private reader = new CecReader();
  private modeWait: ((m: number) => void) | null = null;
  private txUntil = 0;
  private txTimer: ReturnType<typeof setTimeout> | null = null;
  private powerNoted = false;
  /** The radio said it's in its FT8 screen (asked, or it told us when it opened it). */
  private ready = false;
  /** The band DitDahDeck was on when the FT8 screen was opened, taken as the band of the radio's VFO: it transmits
   * through that band's filter and power amplifier (its VFO's TX frequency, radio.c RADIO_SetTxParameters), whatever
   * frequency DitDahDeck sets. Another band needs the VFO changed and the screen opened again. */
  private screenBand: string | null = null;

  constructor(private transport: Transport, private opts: UvK5Options = {}) {
    this.caps = { modes: ['USB'], maxPowerW: 5, minPowerW: 0, hasTuner: false, hasCwTextSend: false, bands: opts.hfBands ? ['10', '6', '2', '70c'] : ['2', '70c'] };
    transport.onData = (c) => this.onData(c);
    transport.onClose = () => { this.update({ connected: false, tx: false }); this.onLog?.('err', 'Radio disconnected'); };
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private send(b: Uint8Array, what: string) { this.onLog?.('tx', what); return this.transport.write(b); }

  private onData(c: Uint8Array) {
    for (const m of this.reader.push(c)) {
      if (m.cmd !== 0x21) continue;
      if (m.d1 === 0x02) { this.modeWait?.(m.d2); this.modeWait = null; }
      else if (m.d1 === 0xb1) {
        // Opening its FT8 screen puts the radio back on its own VFO frequency: DitDahDeck's goes to it again.
        this.ready = !!m.d2;
        if (m.d2) this.screenBand = uvk5Band(this.state.freqHz);
        this.update({ guide: m.d2 ? undefined : UVK5_GUIDE.reopen });
        this.onLog?.('rx', m.d2 ? 'The UV-K5 opened its FT8 screen' : 'The UV-K5 left its FT8 screen');
        if (m.d2 && this.state.connected) void this.send(cecModeFt8(), 'FT8 mode').then(() => this.setFrequency(this.state.freqHz)).catch(() => undefined);
      }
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
    let freqHz = this.opts.freqHz || 144_174_000;
    if (freqHz < 100e6 && !this.opts.hfBands) freqHz = 144_174_000; // 10 m / 6 m only with the filter setting
    this.update({ connected: true, model: 'UV-K5 (CEC)', mode: 'USB', freqHz, powerW: 5 });
    const m = await this.askMode();
    this.ready = m === 2;
    if (m === 2) this.screenBand = uvk5Band(freqHz);
    this.update({ guide: m === 2 ? undefined : m === 1 ? UVK5_GUIDE.open : UVK5_GUIDE.setup });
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
    const b = uvk5Band(hz);
    if (this.ready && this.screenBand && b !== this.screenBand) {
      this.update({ guide: UVK5_GUIDE.band(b) });
      this.onLog?.('err', `Band changed to ${b}: set the radio's VFO to ${b} and open its FT8 screen again before transmitting`);
    } else if (this.ready && this.state.guide?.startsWith('Band changed')) this.update({ guide: undefined });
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

  /** Transmitting below 2 m needs the filter setting. */
  private checkBand() {
    if (this.state.freqHz < 100e6 && !this.opts.hfBands) throw new Error('10 m and 6 m on the UV-K5 need an external low-pass or band-pass filter: turn them on in Settings → Radio once one is fitted. Nothing was sent');
  }
  /** Store a WSPR beacon in the radio's slot 1 (needs its FT8 screen); the radio then sends it from Menu → T.WSPR. */
  async saveWspr(symbols: number[], audioHz: number, name: string): Promise<void> {
    this.checkBand();
    if (this.state.freqHz >= 400e6) throw new Error('The UV-K5 sends WSPR on 10 m, 6 m and 2 m only (its firmware has no 70 cm WSPR)');
    await this.ensureReady();
    await this.send(cecWsprSave(0, name, symbols, audioHz), `WSPR beacon stored in slot 1 (${name})`);
  }
  /** One WSPR transmission from the FT8 screen (162 symbols, 110.6 s; call 1 s into an even minute). */
  async sendWspr(symbols: number[], audioHz: number): Promise<void> {
    if (Date.now() < this.txUntil) throw new Error('The UV-K5 is still sending the last transmission');
    this.checkBand();
    if (this.state.freqHz >= 400e6) throw new Error('The UV-K5 sends WSPR on 10 m, 6 m and 2 m only (its firmware has no 70 cm WSPR). Nothing was sent');
    await this.ensureReady();
    await this.send(cecWspr(symbols, audioHz), `WSPR at ${Math.round(audioHz)} Hz`);
    this.keyedFor(CEC_WSPR_MS);
  }
  private async ensureReady() {
    if (this.ready && this.screenBand && uvk5Band(this.state.freqHz) !== this.screenBand) {
      throw new Error(`The radio's FT8 screen was opened on ${this.screenBand}: set its VFO to ${uvk5Band(this.state.freqHz)} and long-press MENU again (it transmits through the band its VFO is on). Nothing was sent`);
    }
    if (this.ready) return;
    const m = await this.askMode(500);
    this.ready = m === 2;
    if (this.ready) this.screenBand = uvk5Band(this.state.freqHz);
    this.update({ guide: this.ready ? undefined : m === 1 ? UVK5_GUIDE.open : UVK5_GUIDE.setup });
    if (!this.ready) throw new Error(m === 1 ? 'The UV-K5 isn\'t in its FT8 screen: long-press MENU on the radio. Nothing was sent' : 'No answer from the UV-K5: turn DIG.M on in its menu and long-press MENU to open its FT8 screen. Nothing was sent');
  }
  private keyedFor(ms: number) {
    this.txUntil = Date.now() + ms;
    this.update({ tx: true });
    if (this.txTimer) clearTimeout(this.txTimer);
    this.txTimer = setTimeout(() => { this.txTimer = null; this.update({ tx: false }); }, ms + 200);
  }
  /** One FT8 transmission (the radio sends it at once: call at the start of the slot). */
  async sendFt8Tones(tones: number[], audioHz: number): Promise<void> {
    if (Date.now() < this.txUntil) throw new Error('The UV-K5 is still sending the last transmission');
    this.checkBand();
    // Not known to be in its FT8 screen: ask (quickly) before sending, so nothing goes out to a radio that isn't listening.
    await this.ensureReady();
    await this.send(cecFt8(tones, audioHz), `FT8 at ${Math.round(audioHz)} Hz`);
    this.keyedFor(CEC_FT8_MS);
  }
  /** Still sending (it can't be stopped partway). */
  get sending() { return Date.now() < this.txUntil; }
}
