// Yaesu FT-817 / FT-818 / FT-857 / FT-897: the older binary CAT (as in Hamlib's rigs/yaesu/ft817.c and ft857.c).
// Every command is 5 bytes: four parameter bytes then the opcode. Replies are raw bytes:
//  - 0x03 read frequency and mode → 5 bytes: frequency in BCD (10 Hz units, most significant first) and the mode
//  - 0xE7 read RX status → 1 byte: S-meter in the low nibble (0–9 = S0–S9, 10–15 = +10 … +60 dB)
//  - 0xF7 read TX status → 1 byte: bit 7 clear while transmitting, bit 5 split, power bars in the low nibble
// Set commands: 0x01 frequency, 0x07 mode, 0x08/0x88 PTT on/off, 0x02/0x82 split on/off, 0x81 toggle VFO A/B.
// Some set commands answer one byte (PTT on/off), so stray bytes are cleared before each read.
// Power can't be set over CAT (only through the radio's EEPROM, which DitDahDeck doesn't touch), and there is no
// keyer-text command. Data modes use DIG, whose sideband (USER-U etc.) is chosen in the radio's menu.
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { CmdQueue } from './cmdqueue';

export type Ft817Model = 'ft817' | 'ft857' | 'ft897';
const LABELS: Record<Ft817Model, string> = { ft817: 'FT-817 / FT-818', ft857: 'FT-857', ft897: 'FT-897' };
const MAX_W: Record<Ft817Model, number> = { ft817: 5, ft857: 100, ft897: 100 };

const MODE_TO_CODE: Partial<Record<Mode, number>> = { LSB: 0x00, USB: 0x01, CW: 0x02, 'CW-R': 0x03, AM: 0x04, FM: 0x08, 'DATA-U': 0x0a, 'DATA-L': 0x0a };
export function ft817Mode(code: number): Mode {
  switch (code & 0x7f) { // the top bit marks the narrow filter (CW-N, FM-N…)
    case 0x00: return 'LSB';
    case 0x01: return 'USB';
    case 0x02: return 'CW';
    case 0x03: return 'CW-R';
    case 0x04: return 'AM';
    case 0x06: case 0x08: return 'FM';
    case 0x0a: return 'DATA-U';
    case 0x0c: return 'DATA-U'; // PKT
    default: return 'OTHER';
  }
}
/** Frequency (Hz) → the four BCD bytes (10 Hz units). */
export function freqToBcd4(hz: number): number[] {
  const s = String(Math.round(hz / 10)).padStart(8, '0').slice(-8);
  return [0, 2, 4, 6].map((i) => (Number(s[i]) << 4) | Number(s[i + 1]));
}
export function bcd4ToFreq(b: ArrayLike<number>): number {
  let v = 0;
  for (let i = 0; i < 4; i++) v = v * 100 + (b[i] >> 4) * 10 + (b[i] & 15);
  return v * 10;
}
export function ft817SLabel(n: number): string { return n <= 9 ? `S${n}` : `S9+${(n - 9) * 10}`; }

export class Ft817 implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private buf: number[] = [];
  private waiter: (() => void) | null = null;
  private queue = new CmdQueue();
  private polling = false;
  private holdUntil = 0;
  private misses = 0;
  private digiLower = false;
  timeoutMs = 500;

  constructor(private transport: Transport, private model: Ft817Model = 'ft817', private opts: { pollMs?: number } = {}) {
    this.caps = {
      modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'DATA-U'],
      maxPowerW: MAX_W[model], minPowerW: 0, hasTuner: false, hasCwTextSend: false,
      bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'],
    };
    transport.onData = (d) => { for (const b of d) this.buf.push(b); const w = this.waiter; this.waiter = null; w?.(); };
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }

  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private hold(ms = 400) { this.holdUntil = performance.now() + ms; }
  private hex = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');

  /** One command, and (when `reply` > 0) its answer; serialised so answers can't get mixed up. */
  private cmd(bytes: number[], reply = 0, urgent = false): Promise<number[]> {
    const run = async () => {
      this.buf = [];
      this.onLog?.('tx', this.hex(bytes));
      await this.transport.write(new Uint8Array(bytes));
      if (!reply) { await new Promise((r) => setTimeout(r, 30)); return []; }
      const deadline = performance.now() + this.timeoutMs;
      while (this.buf.length < reply) {
        const left = deadline - performance.now();
        if (left <= 0) throw new Error(`No answer from the ${LABELS[this.model]}`);
        await new Promise<void>((r) => { this.waiter = r; setTimeout(r, left); });
      }
      const out = this.buf.slice(0, reply);
      this.buf = this.buf.slice(reply);
      this.onLog?.('rx', this.hex(out));
      return out;
    };
    return this.queue.run(run, urgent);
  }

  private async readFreqMode() {
    const r = await this.cmd([0, 0, 0, 0, 0x03], 5);
    if (performance.now() < this.holdUntil) return;
    const freqHz = bcd4ToFreq(r);
    let mode = ft817Mode(r[4]);
    if (mode === 'DATA-U' && this.digiLower) mode = 'DATA-L';
    if (freqHz) this.update({ freqHz, mode });
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    let ok = false;
    for (let i = 0; i < 3 && !ok; i++) { try { await this.readFreqMode(); ok = this.state.freqHz > 0; } catch { /* retry */ } }
    if (!ok) {
      await this.transport.close();
      throw new Error(`No reply from the ${LABELS[this.model]}. Check the CAT cable, and that CAT RATE in the radio's menu matches the baud rate here (38400 is quickest).`);
    }
    this.update({ connected: true, model: `Yaesu ${LABELS[this.model]}` });
    this.polling = true;
    void this.pollLoop();
  }

  private async pollLoop() {
    while (this.polling) {
      const t0 = performance.now();
      try {
        await this.readFreqMode();
        const tx = (await this.cmd([0, 0, 0, 0, 0xf7], 1))[0];
        const keyed = (tx & 0x80) === 0;
        if (keyed) {
          const bars = tx & 0x0f;
          this.update({ tx: true, poMeter: bars / 15, swrLabel: tx & 0x40 ? 'High' : '' });
        } else {
          const rx = (await this.cmd([0, 0, 0, 0, 0xe7], 1))[0];
          const s = rx & 0x0f;
          this.update({ tx: false, sMeter: s / 15, sLabel: ft817SLabel(s), split: (tx & 0x20) !== 0 });
        }
        this.misses = 0;
      } catch (e) {
        if (++this.misses === 3) this.onLog?.('err', `${(e as Error).message}: slowing down polling`);
      }
      const every = this.misses >= 3 ? 2000 : (this.opts.pollMs ?? 300);
      await new Promise((r) => setTimeout(r, Math.max(30, every - (performance.now() - t0))));
    }
  }

  async disconnect(): Promise<void> {
    this.polling = false;
    try { if (this.state.tx) await this.cmd([0, 0, 0, 0, 0x88]); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number): Promise<void> {
    hz = Math.round(Math.max(100_000, Math.min(470_000_000, hz)) / 10) * 10;
    this.hold(); this.update({ freqHz: hz });
    await this.cmd([...freqToBcd4(hz), 0x01], 0, true);
  }
  async setMode(m: Mode): Promise<void> {
    const code = MODE_TO_CODE[m];
    if (code === undefined) throw new Error(`Mode ${m} isn't available on the ${LABELS[this.model]}`);
    this.digiLower = m === 'DATA-L';
    this.hold(); this.update({ mode: m });
    await this.cmd([code, 0, 0, 0, 0x07], 0, true);
  }
  async setPtt(on: boolean): Promise<void> {
    await this.cmd([0, 0, 0, 0, on ? 0x08 : 0x88], 0, true);
    this.update({ tx: on });
  }
  async setPower(_w: number): Promise<void> {
    this.onLog?.('info', `The ${LABELS[this.model]}'s power is set on the radio (its menu or knob), not over CAT.`);
  }
  async selectVfo(v: 'A' | 'B'): Promise<void> {
    if (v === this.state.vfo) return;
    await this.cmd([0, 0, 0, 0, 0x81]); // toggle A/B
    this.update({ vfo: v });
    await this.readFreqMode();
  }
  async swapVfo(): Promise<void> {
    await this.cmd([0, 0, 0, 0, 0x81]);
    this.update({ vfo: this.state.vfo === 'A' ? 'B' : 'A' });
    await this.readFreqMode();
  }
  async tune(): Promise<void> { throw new Error(`The ${LABELS[this.model]} has no tuner to start over CAT`); }
  async setSplit(on: boolean): Promise<void> { await this.cmd([0, 0, 0, 0, on ? 0x02 : 0x82]); this.update({ split: on }); }

  controls(): RigControl[] { return [{ id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' }]; }
  async readControls(): Promise<Record<string, number>> { return { split: this.state.split ? 1 : 0 }; }
  async setControl(id: string, v: number): Promise<void> { if (id === 'split') await this.setSplit(!!v); }
}
