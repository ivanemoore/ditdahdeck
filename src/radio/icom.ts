// Icom CI-V radios over USB (IC-7300, IC-705, IC-7610, IC-9700, IC-7100…). Same framing as the G90 (civ.ts).
// Commands from Icom's CI-V reference: 03/05 frequency, 04/06 mode (+ filter), 26 00 mode + data mode, 07 VFO,
// 0F split, 14 0A RF power, 14 0C key speed, 15 02 S meter, 15 11 power out, 15 12 SWR, 15 15 supply voltage
// (where the radio has the Vd meter), 17 send CW text (FF stops it), 14 09 CW pitch, 16 47 break-in (off/semi/full),
// 28 00 nn play voice memory nn (00 stops), 1C 00 PTT, 1C 01 02 start the tuner.
// The CI-V reference has no command to play the radio's CW keyer memories: DitDahDeck's own CW macros send their
// text through command 17 instead.
// Network Icoms (and anything Hamlib or FLRig can drive) connect through rigctld or FLRig instead.
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { bcdToFreq, bcdToNum, CivLink, freqToBcd, numToBcd2, civVolts } from './civ';
import { civSLabel } from './g90';
import { swrFromRaw } from './ft710';

export interface IcomModel {
  id: string;
  name: string;
  /** Default CI-V address. */
  addr: number;
  maxW: number;
  minW: number;
  bands: string[];
  tuner: boolean;
  /** Reports the supply voltage (15 15). */
  vd: boolean;
  /** Voice TX memories playable over CI-V (28 00 nn): how many. */
  voice?: number;
}
const HF = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'];
/** CI-V 14 09 (0–255) → CW pitch in Hz (300–900, in 5 Hz steps as the radio shows it). */
export const icomPitchHz = (raw: number) => Math.round((300 + (raw / 255) * 600) / 5) * 5;
/** What Icom's keyer sends from command 17 (letters, digits, / ? . - , : ' ( ) = + " @ and space). */
export const sanitizeIcomCw = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 /?.,\-:'()=+"@]/g, '').replace(/\s+/g, ' ');
/** Split CW text into command-17 frames of up to 30 characters, at spaces where it can. */
export function icomCwChunks(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > 30) {
    let cut = rest.lastIndexOf(' ', 30);
    if (cut <= 0) cut = 30;
    out.push(rest.slice(0, cut + (rest[cut] === ' ' ? 1 : 0)));
    rest = rest.slice(cut + (rest[cut] === ' ' ? 1 : 0));
  }
  if (rest) out.push(rest);
  return out;
}

export const ICOM_MODELS: IcomModel[] = [
  { id: 'ic7300', name: 'Icom IC-7300', addr: 0x94, maxW: 100, minW: 2, bands: HF, tuner: true, vd: true, voice: 8 },
  { id: 'ic705', name: 'Icom IC-705', addr: 0xa4, maxW: 10, minW: 0.5, bands: [...HF, '2', '70c'], tuner: false, vd: true, voice: 8 },
  { id: 'ic7610', name: 'Icom IC-7610', addr: 0x98, maxW: 100, minW: 2, bands: HF, tuner: true, vd: true, voice: 8 },
  { id: 'ic9700', name: 'Icom IC-9700', addr: 0xa2, maxW: 100, minW: 0.5, bands: ['2', '70c'], tuner: false, vd: true, voice: 8 },
  { id: 'ic7100', name: 'Icom IC-7100', addr: 0x88, maxW: 100, minW: 2, bands: [...HF, '2', '70c'], tuner: false, vd: false },
];
export const icomModel = (id: string) => ICOM_MODELS.find((m) => m.id === id);

const MODE_TO_CODE: Partial<Record<Mode, number>> = { LSB: 0x00, USB: 0x01, AM: 0x02, CW: 0x03, RTTY: 0x04, FM: 0x05, 'CW-R': 0x07, 'RTTY-R': 0x08 };
const CODE_TO_MODE: Record<number, Mode> = { 0x00: 'LSB', 0x01: 'USB', 0x02: 'AM', 0x03: 'CW', 0x04: 'RTTY', 0x05: 'FM', 0x07: 'CW-R', 0x08: 'RTTY-R' };

export interface IcomOptions { address?: number; pollMs?: number }

export class Icom implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private link: CivLink;
  private polling = false;
  private misses = 0;
  private holdUntil = 0;
  private pollMs: number;
  private has26 = true;
  private ctl: Record<string, number> = {};

  constructor(private transport: Transport, readonly model: IcomModel, opts: IcomOptions = {}) {
    this.caps = {
      modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'RTTY', 'RTTY-R', 'DATA-U', 'DATA-L'],
      modeLabels: { 'DATA-U': 'USB-D', 'DATA-L': 'LSB-D' },
      bands: model.bands, maxPowerW: model.maxW, minPowerW: model.minW, hasTuner: model.tuner, hasCwTextSend: true,
    };
    this.pollMs = opts.pollMs ?? 250;
    this.link = new CivLink(transport, opts.address ?? model.addr);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }

  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private hold(ms = 300) { this.holdUntil = performance.now() + ms; }
  private pct(w: number) { return Math.round((Math.max(0, Math.min(this.model.maxW, w)) / this.model.maxW) * 255); }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    let freq = 0;
    for (let i = 0; i < 3 && !freq; i++) { try { freq = bcdToFreq(await this.link.read(0x03)); } catch { /* retry */ } }
    if (!freq) {
      await this.transport.close();
      throw new Error(`No reply from the ${this.model.name}. Check its CI-V address (${this.link.radioAddr.toString(16).toUpperCase()}h), that CI-V USB Baud Rate matches (or is Auto), and that CI-V USB Echo Back is off.`);
    }
    this.update({ connected: true, model: this.model.name, freqHz: freq });
    try { await this.readMode(); } catch { /* ignore */ }
    try { await this.readPower(); } catch { /* ignore */ }
    try { const k = bcdToNum(await this.link.read(0x14, 0x0c)); this.update({ keySpeedWpm: Math.round(6 + (k / 255) * 42) }); } catch { /* ignore */ }
    try { this.update({ cwPitchHz: icomPitchHz(bcdToNum(await this.link.read(0x14, 0x09))) }); } catch { /* ignore */ }
    this.polling = true;
    void this.pollLoop();
  }

  private async readMode() {
    if (this.has26) {
      try {
        const d = await this.link.read(0x26, 0x00); // [mode, data 0–3, filter]
        if (d.length >= 2) {
          const base = CODE_TO_MODE[d[0]] ?? 'OTHER';
          const data = !!d[1] && (base === 'USB' || base === 'LSB');
          this.update({ mode: data ? (base === 'USB' ? 'DATA-U' : 'DATA-L') : base });
          return;
        }
      } catch { this.has26 = false; }
    }
    const d = await this.link.read(0x04);
    this.update({ mode: CODE_TO_MODE[d[0]] ?? 'OTHER' });
  }

  private async pollLoop() {
    let n = 0;
    while (this.polling) {
      const t0 = performance.now();
      if (t0 >= this.holdUntil) {
        try {
          const f = bcdToFreq(await this.link.read(0x03));
          if (f) this.update({ freqHz: f });
          if (n % 3 === 0) await this.readMode();
          if (n % 12 === 6 && !this.state.tx) await this.readPower();
          if (this.state.tx) {
            const po = bcdToNum(await this.link.read(0x15, 0x11));
            const swr = bcdToNum(await this.link.read(0x15, 0x12));
            const s = swrFromRaw(swr);
            this.update({ poMeter: Math.min(1, po / 255), swrMeter: Math.min(1, swr / 255), swrLabel: s >= 9.9 ? '∞' : s.toFixed(1) });
          } else {
            const raw = bcdToNum(await this.link.read(0x15, 0x02));
            this.update({ sMeter: Math.min(1, raw / 241), sLabel: civSLabel(raw) });
          }
          // Supply voltage: Icom's Vd meter reads 0 = 0 V, 13 = 10 V, 241 = 16 V.
          if (this.model.vd && n % 10 === 2) {
            try {
              const v = bcdToNum(await this.link.read(0x15, 0x15));
              this.update({ supplyV: civVolts(v) });
            } catch { /* not on this model */ }
          }
          this.misses = 0;
        } catch (e) {
          if (++this.misses === 3) this.onLog?.('err', `${(e as Error).message}: slowing down polling`);
        }
      }
      n++;
      const base = this.misses >= 3 ? 3000 : this.pollMs;
      await new Promise((r) => setTimeout(r, Math.max(30, base - (performance.now() - t0))));
    }
  }

  async disconnect() {
    this.polling = false;
    try { if (this.state.tx) await this.link.set(0x1c, [0x00, 0x00]); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number) {
    hz = Math.round(Math.max(30_000, Math.min(1_400_000_000, hz)));
    this.hold();
    this.update({ freqHz: hz });
    await this.link.set(0x05, freqToBcd(hz), true);
  }

  async setMode(m: Mode) {
    const data = m === 'DATA-U' || m === 'DATA-L';
    const code = MODE_TO_CODE[m === 'DATA-U' ? 'USB' : m === 'DATA-L' ? 'LSB' : m];
    if (code === undefined) throw new Error(`Mode ${m} isn't available on the ${this.model.name}`);
    this.hold(800);
    this.update({ mode: m });
    if (this.has26) {
      try { await this.link.set(0x26, [0x00, code, data ? 0x01 : 0x00, 0x01], true); return; } catch { this.has26 = false; }
    }
    await this.link.set(0x06, [code, 0x01], true);
    if (data) this.onLog?.('err', `This ${this.model.name} didn't take the data mode over CAT: using ${m === 'DATA-U' ? 'USB' : 'LSB'}`);
  }

  async setPtt(on: boolean) {
    await this.link.set(0x1c, [0x00, on ? 0x01 : 0x00], true);
    this.update({ tx: on, ...(on ? {} : { poMeter: null, swrMeter: null }) });
  }

  async readPower() {
    const p = bcdToNum(await this.link.read(0x14, 0x0a));
    const w = (p / 255) * this.model.maxW;
    this.update({ powerW: Math.max(this.model.minW, this.model.maxW <= 10 ? Math.round(w * 10) / 10 : Math.round(w)) });
  }

  async setPower(w: number) {
    w = Math.max(this.model.minW, Math.min(this.model.maxW, w));
    this.update({ powerW: w });
    await this.link.set(0x14, [0x0a, ...numToBcd2(this.pct(w))]);
  }

  async selectVfo(v: 'A' | 'B') {
    await this.link.set(0x07, [v === 'B' ? 0x01 : 0x00]);
    this.update({ vfo: v });
    try { this.update({ freqHz: bcdToFreq(await this.link.read(0x03)) }); } catch { /* ignore */ }
  }

  async swapVfo() {
    await this.link.set(0x07, [0xb0]);
    try { this.update({ freqHz: bcdToFreq(await this.link.read(0x03)) }); } catch { /* ignore */ }
  }

  async tune() {
    if (!this.model.tuner) throw new Error(`The ${this.model.name} has no internal tuner`);
    await this.link.set(0x1c, [0x01, 0x02]);
  }

  /** CW text through the radio's keyer: command 17, up to 30 characters a frame, split between words. The radio
   *  refuses a frame (NG) while its buffer is full: wait and send it again. Break-in is turned on (semi) if it's off,
   *  or the keyer only plays the sidetone. */
  async sendCw(text: string) {
    const clean = sanitizeIcomCw(text).trim();
    if (!clean) return;
    this.cwAbort = false;
    if (!this.bkChecked) {
      this.bkChecked = true;
      try {
        const bk = (await this.link.read(0x16, 0x47))[0] ?? 0;
        if (bk === 0) { await this.link.set(0x16, [0x47, 0x01]); this.onLog?.('info', `${this.model.name}: break-in was off; turned on semi break-in so the CW text transmits`); }
      } catch { /* not on this model */ }
    }
    for (const chunk of icomCwChunks(clean)) {
      for (let tries = 0; ; tries++) {
        if (this.cwAbort) return;
        try { await this.link.set(0x17, [...chunk].map((c) => c.charCodeAt(0))); break; }
        catch (e) {
          if (tries >= 60 || !/refused/.test((e as Error).message)) throw e;
          await new Promise((r) => setTimeout(r, 150)); // buffer full: let it send some
        }
      }
    }
  }
  /** Stop sending CW: command 17 with FF. */
  stopCw() { this.cwAbort = true; void this.link.set(0x17, [0xff]).catch(() => undefined); }
  private cwAbort = false;
  private bkChecked = false;

  /** CW pitch (sidetone and receive offset): 14 09, 0–255 for 300–900 Hz. */
  async setCwPitch(hz: number) {
    hz = Math.max(300, Math.min(900, Math.round(hz)));
    await this.link.set(0x14, [0x09, ...numToBcd2(Math.round(((hz - 300) / 600) * 255))]);
    this.update({ cwPitchHz: hz });
  }

  /** Play a voice TX memory (28 00 nn). */
  async playVoice(channel: number) {
    const n = this.model.voice ?? 0;
    if (!n) throw new Error(`The ${this.model.name}'s voice memories can't be played over CI-V`);
    if (channel < 1 || channel > n) throw new Error(`Voice memory ${channel}: the ${this.model.name} has T1–T${n}`);
    await this.link.set(0x28, [0x00, channel]);
  }
  async stopVoice() { if (this.model.voice) await this.link.set(0x28, [0x00, 0x00]); }

  async setKeySpeed(wpm: number) {
    wpm = Math.max(6, Math.min(48, Math.round(wpm)));
    await this.link.set(0x14, [0x0c, ...numToBcd2(Math.round(((wpm - 6) / 42) * 255))]);
    this.update({ keySpeedWpm: wpm });
  }

  // ---------------- Rig panel ----------------
  controls(): RigControl[] {
    return [
      { id: 'pre', label: 'Preamp', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'P.AMP 1' }, { v: 2, label: 'P.AMP 2' }] },
      { id: 'att', label: 'ATT', kind: 'toggle', group: 'Receive' },
      { id: 'agc', label: 'AGC', kind: 'select', group: 'Receive', options: [{ v: 1, label: 'Fast' }, { v: 2, label: 'Mid' }, { v: 3, label: 'Slow' }] },
      { id: 'nb', label: 'NB', kind: 'toggle', group: 'Noise' },
      { id: 'nr', label: 'NR', kind: 'toggle', group: 'Noise' },
      { id: 'anf', label: 'Auto notch', kind: 'toggle', group: 'Noise' },
      { id: 'comp', label: 'Compressor', kind: 'toggle', group: 'Transmit' },
      { id: 'bkin', label: 'Break-in', kind: 'select', group: 'Transmit', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'Semi' }, { v: 2, label: 'Full' }], hint: 'CW' },
      { id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' },
    ];
  }
  async readControls(): Promise<Record<string, number>> {
    const r = async (id: string, cmd: number, sub: number | undefined, map: (d: number[]) => number) => {
      try { this.hold(); this.ctl[id] = map(await this.link.read(cmd, sub)); } catch { /* not on this model */ }
    };
    await r('pre', 0x16, 0x02, (d) => d[0] ?? 0);
    await r('agc', 0x16, 0x12, (d) => d[0] ?? 2);
    await r('nb', 0x16, 0x22, (d) => (d[0] ? 1 : 0));
    await r('nr', 0x16, 0x40, (d) => (d[0] ? 1 : 0));
    await r('anf', 0x16, 0x41, (d) => (d[0] ? 1 : 0));
    await r('comp', 0x16, 0x44, (d) => (d[0] ? 1 : 0));
    await r('bkin', 0x16, 0x47, (d) => d[0] ?? 0);
    await r('att', 0x11, undefined, (d) => (d[0] ? 1 : 0));
    await r('split', 0x0f, undefined, (d) => (d[0] === 1 ? 1 : 0));
    return { ...this.ctl };
  }
  async setControl(id: string, v: number): Promise<void> {
    this.hold(500);
    switch (id) {
      case 'pre': await this.link.set(0x16, [0x02, v]); break;
      case 'agc': await this.link.set(0x16, [0x12, v]); break;
      case 'nb': await this.link.set(0x16, [0x22, v ? 1 : 0]); break;
      case 'nr': await this.link.set(0x16, [0x40, v ? 1 : 0]); break;
      case 'anf': await this.link.set(0x16, [0x41, v ? 1 : 0]); break;
      case 'comp': await this.link.set(0x16, [0x44, v ? 1 : 0]); break;
      case 'bkin': await this.link.set(0x16, [0x47, v]); this.bkChecked = true; break;
      case 'att': await this.link.set(0x11, [v ? 0x20 : 0x00]); break; // 20 dB on the IC-7300 / 7610
      case 'split': await this.link.set(0x0f, [v ? 1 : 0]); this.update({ split: !!v }); break;
      default: throw new Error(`Unknown control ${id}`);
    }
    this.ctl[id] = v;
  }
}
