// Xiegu CI-V driver: the G90, and through XIEGU_MODELS the X6100, X6200, G106 and X5105 (addresses, power and bands
// from Hamlib's rigs/icom/xiegu.c and the radios' specs). G90: default address 0x70, 19200 bps, cable to the display
// head's COMM port.
// Supported per the Xiegu/Radioddity CI-V table: 03/05 freq, 04/06 mode, 07 VFO, 15 02/11/12 meters,
// 14 0A power, 1C 00 PTT, 1C 01 tuner, 26 mode + data (U-D / L-D, firmware 1.8+). No CW-text keyer over CAT.
import { defined, emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { bcdToFreq, bcdToNum, civVolts, CivLink, freqToBcd, numToBcd2 } from './civ';
import { swrFromRaw } from './ft710';

const MODE_TO_CODE: Partial<Record<Mode, number>> = { LSB: 0x00, USB: 0x01, AM: 0x02, CW: 0x03, 'CW-R': 0x07 };
const CODE_TO_MODE: Record<number, Mode> = { 0x00: 'LSB', 0x01: 'USB', 0x02: 'AM', 0x03: 'CW', 0x05: 'FM', 0x07: 'CW-R' };
export type XieguModelId = 'g90' | 'x6100' | 'x6200' | 'g106' | 'x5105';
export interface XieguModel {
  id: XieguModelId; label: string; address: number; maxW: number; minW: number; bands: string[];
  /** AGC codes: the G90's (0 off, 1 fast, 2 slow, 3 auto) or Icom's usual (1 fast, 2 mid, 3 slow). */
  agc: 'g90' | 'icom';
  hasTuner: boolean;
  note: string;
}
const HF = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10'];
export const XIEGU_MODELS: Record<XieguModelId, XieguModel> = {
  g90: { id: 'g90', label: 'G90', address: 0x70, maxW: 20, minW: 1, bands: HF, agc: 'g90', hasTuner: true, note: '' },
  x6100: { id: 'x6100', label: 'X6100', address: 0xa4, maxW: 10, minW: 1, bands: [...HF, '6'], agc: 'icom', hasTuner: true, note: 'X6100: one USB cable gives CAT and a sound card. Its CI-V address is 0xA4 (Settings → Radio if you changed it); set the CI-V baud in its menu to match.' },
  x6200: { id: 'x6200', label: 'X6200', address: 0xa4, maxW: 8, minW: 1, bands: [...HF, '6'], agc: 'icom', hasTuner: true, note: 'X6200: one USB cable gives CAT and a sound card. Its CI-V address is 0xA4 (Settings → Radio if you changed it); set the CI-V baud in its menu to match.' },
  g106: { id: 'g106', label: 'G106', address: 0x70, maxW: 5, minW: 1, bands: HF, agc: 'g90', hasTuner: false, note: 'G106: CAT over CI-V (address 0x70 unless you changed it). For FT8 use its USB sound card if your unit has one, or an audio interface.' },
  x5105: { id: 'x5105', label: 'X5105', address: 0x70, maxW: 5, minW: 1, bands: [...HF, '6'], agc: 'icom', hasTuner: true, note: 'X5105: CAT over CI-V (address 0x70), 19200 baud. FT8 needs an audio interface (e.g. a Digirig).' },
};
export const isXiegu = (id: string): boolean => id in XIEGU_MODELS;

/** Icom-style S-meter scale: S0 = 0, S9 = 120, S9+60 = 241. */
export function civSLabel(raw: number): string {
  if (raw <= 120) return `S${Math.max(0, Math.min(9, Math.round(raw / 120 * 9)))}`;
  const over = Math.round(((raw - 120) / 121) * 60 / 5) * 5;
  return over <= 0 ? 'S9' : `S9+${Math.min(60, over)}`;
}

export interface G90Options { address?: number; pollMs?: number; model?: XieguModel }

export class G90 implements Radio {
  readonly caps: RadioCapabilities;
  readonly model: XieguModel;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private link: CivLink;
  private polling = false;
  private misses = 0;
  private holdUntil = 0;
  private opts: Required<Omit<G90Options, 'model'>>;
  /** Whether the radio takes command 0x26 (mode + data: U-D / L-D), firmware 1.8 and later. null = not known yet. */
  private data26: boolean | null = null;
  /** Whether the radio can report U-D / L-D (command 0x26 read); setting it can work when reading doesn't. */
  private read26: boolean | null = null;
  /** The data mode as last set here, for when the radio can't report it. */
  private dataOn = false;
  /** Whether the radio answers Icom's supply-voltage read (15 15). Xiegu doesn't list it for the G90, so it's
   *  tried once on connect and used only if the answer looks like a real voltage. */
  private vd = false;

  constructor(private transport: Transport, opts: G90Options = {}) {
    this.model = opts.model ?? XIEGU_MODELS.g90;
    this.caps = {
      modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'DATA-U', 'DATA-L'],
      modeLabels: { 'DATA-U': 'U-D', 'DATA-L': 'L-D' },
      bands: [...this.model.bands],
      maxPowerW: this.model.maxW, minPowerW: this.model.minW, hasTuner: this.model.hasTuner, hasCwTextSend: false,
    };
    // Options passed as undefined ("use the default") must not replace the defaults: an undefined pollMs made the poll
    // loop wait NaN ms, i.e. not at all, flooding the radio with hundreds of commands a second and starving CW keying.
    const { model: _m, ...rest } = opts;
    this.opts = { address: this.model.address, pollMs: 300, ...defined(rest) };
    this.link = new CivLink(transport, this.opts.address);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }

  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private hold(ms = 300) { this.holdUntil = performance.now() + ms; }

  async connect(): Promise<void> {
    this.ctl = {};
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    let freq = 0;
    for (let i = 0; i < 3 && !freq; i++) { try { freq = bcdToFreq(await this.link.read(0x03)); } catch { /* retry */ } }
    if (!freq) {
      await this.transport.close();
      throw new Error(this.model.id === 'g90'
        ? 'No reply from the G90. Check the cable goes to the display head\'s COMM port, the baud rate is 19200, and the CI-V address is 0x70.'
        : `No reply from the ${this.model.label}. Check the cable, that the baud rate matches the radio's CI-V baud, and the CI-V address (0x${this.opts.address.toString(16).toUpperCase()}).`);
    }
    this.update({ connected: true, model: `Xiegu ${this.model.label}`, freqHz: freq });
    try { await this.readMode(); } catch { /* ignore */ }
    try { const p = bcdToNum(await this.link.read(0x14, 0x0a)); this.update({ powerW: Math.round(p / 255 * this.model.maxW) }); } catch { /* ignore */ }
    await this.readVolts(true);
    this.polling = true;
    void this.pollLoop();
  }

  private async readVolts(probe = false) {
    try {
      const raw = bcdToNum(await this.link.read(0x15, 0x15));
      const v = civVolts(raw);
      if (v >= 8 && v <= 18) { this.vd = true; this.update({ supplyV: v }); }
      else if (probe) this.vd = false;
    } catch { if (probe) this.vd = false; }
  }

  /** The mode, including U-D / L-D (command 0x26 on firmware 1.8+; plain 0x04 before that). */
  private async readMode() {
    if (this.read26 !== false) {
      try {
        const d = await this.link.read(0x26, 0x00); // [mode, data on/off, filter]
        if (d.length >= 2) {
          this.read26 = true;
          const base = CODE_TO_MODE[d[0]] ?? 'OTHER';
          this.dataOn = !!d[1] && (base === 'USB' || base === 'LSB');
          this.update({ mode: this.dataOn ? (base === 'USB' ? 'DATA-U' : 'DATA-L') : base });
          return;
        }
        this.read26 = false;
      } catch { if (this.read26 === null) this.read26 = false; }
    }
    // The plain mode read can't tell USB from U-D: keep the data mode as it was set here, while the sideband matches.
    const d = await this.link.read(0x04);
    const base = CODE_TO_MODE[d[0]] ?? 'OTHER';
    if (base !== 'USB' && base !== 'LSB') this.dataOn = false;
    const cur = this.state.mode;
    const keep = this.dataOn && ((base === 'USB' && cur === 'DATA-U') || (base === 'LSB' && cur === 'DATA-L'));
    this.update({ mode: keep ? cur : base });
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
          if (n % 10 === 5 && !this.state.tx) await this.readPower(); // the power knob on the radio
          if (this.vd && n % 30 === 15 && !this.state.tx) await this.readVolts();
          if (this.state.tx) {
            const po = bcdToNum(await this.link.read(0x15, 0x11));
            const swr = bcdToNum(await this.link.read(0x15, 0x12));
            const s = swrFromRaw(swr);
            this.update({ poMeter: Math.min(1, po / 255), swrMeter: Math.min(1, swr / 255), swrLabel: s >= 9.9 ? '∞' : s.toFixed(1) });
          } else {
            const raw = bcdToNum(await this.link.read(0x15, 0x02));
            if (raw !== 255 || this.state.sMeter !== null) this.update({ sMeter: Math.min(1, raw / 241), sLabel: civSLabel(raw) });
          }
          this.misses = 0;
        } catch (e) {
          // Back off when the radio goes quiet (powered off/rebooting): heavy polling during G90 power-up
          // can push it into firmware-update mode.
          if (++this.misses === 3) this.onLog?.('err', `${(e as Error).message} — slowing down polling`);
        }
      }
      n++;
      const base = this.misses >= 3 ? 3000 : this.opts.pollMs;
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
    hz = Math.round(Math.max(500_000, Math.min(30_000_000, hz)));
    this.hold();
    this.update({ freqHz: hz });
    await this.link.set(0x05, freqToBcd(hz), true);
  }

  async setMode(m: Mode) {
    const data = m === 'DATA-U' || m === 'DATA-L';
    const code = MODE_TO_CODE[m === 'DATA-U' ? 'USB' : m === 'DATA-L' ? 'LSB' : m];
    if (code === undefined) throw new Error(`Mode ${m} not supported on the ${this.model.label}`);
    this.hold(800);
    if (data && this.data26 !== false) {
      // U-D / L-D: mode, data on, filter 1 (Xiegu CI-V reference: "26 00 00 01 01" = LSB, data, filter 1).
      try {
        await this.link.set(0x26, [0x00, code, 0x01, 0x01], true);
        this.data26 = true;
        this.dataOn = true;
        this.update({ mode: m });
        return;
      } catch {
        this.data26 = false;
        this.onLog?.('err', `This ${this.model.label} doesn't take U-D / L-D over CAT${this.model.id === 'g90' ? ' (needs firmware 1.8 or later)' : ''}: using USB/LSB. Select the data mode on the radio for the rear audio input.`);
      }
    }
    if (!data && this.data26 !== false) {
      // Every other mode (USB, LSB, CW, CW-R, AM) with the same command, data off: some G90s don't act on the
      // plain mode command (0x06), and from U-D it may only change the sideband.
      try {
        await this.link.set(0x26, [0x00, code, 0x00, 0x01], true);
        this.data26 = true;
        this.dataOn = false;
        this.update({ mode: m });
        return;
      } catch { /* older firmware: 0x06 below */ }
    }
    // Plain modes (and data modes on older firmware): command 0x06.
    this.dataOn = false;
    this.update({ mode: data ? (m === 'DATA-U' ? 'USB' : 'LSB') : m });
    // With the filter byte, as Hamlib sends it; without, if the radio refuses that.
    try { await this.link.set(0x06, [code, 0x01], true); } catch { await this.link.set(0x06, [code], true); }
  }

  async setPtt(on: boolean) {
    await this.link.set(0x1c, [0x00, on ? 0x01 : 0x00], true);
    this.update({ tx: on, ...(on ? {} : { poMeter: null, swrMeter: null }) });
  }

  async readPower() {
    const p = bcdToNum(await this.link.read(0x14, 0x0a));
    this.update({ powerW: Math.max(this.caps.minPowerW, Math.round(p / 255 * this.model.maxW)) });
  }

  async setPower(w: number) {
    w = Math.max(this.caps.minPowerW, Math.min(this.model.maxW, Math.round(w)));
    this.update({ powerW: w });
    await this.link.set(0x14, [0x0a, ...numToBcd2(Math.round(w / this.model.maxW * 255))]);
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

  async tune() { await this.link.set(0x1c, [0x01, 0x02]); }

  // ---------------- Rig panel controls (from the G90 CI-V table) ----------------
  // Split (0F) and the compressor (16 44) are left out: a G90 tested on air answers OK (FB) to both but
  // doesn't switch them, so the buttons would do nothing. Use SPL and CMP on the radio.
  private ctl: Record<string, number> = {};
  controls(): RigControl[] {
    // CW mode: keyer speed and pitch (G90 CI-V 14 0C and 14 09). Speed: 0–255 = 5–50 WPM (checked on air; the G90
    // answers the read in binary, e.g. 00 6E, though it takes BCD); the G90's
    // tone runs 500–1100 Hz over 0–255 (checked on air: 0 → 500, 255 → 1100).
    const cw: RigControl[] = this.state.mode.startsWith('CW') ? [
      { id: 'wpm', label: 'Speed', kind: 'range', group: 'CW', min: 5, max: 50, step: 1, unit: 'WPM', hint: 'The radio\'s keyer speed (KEY → SPEED on the radio)' },
      { id: 'pitch', label: 'Tone', kind: 'range', group: 'CW', min: 500, max: 1100, step: 10, unit: 'Hz', hint: 'CW tone (the radio\'s TONE setting)' },
    ] : [];
    return [...cw,
      { id: 'pre', label: 'Preamp', kind: 'toggle', group: 'Receive' },
      { id: 'att', label: 'ATT', kind: 'toggle', group: 'Receive' },
      { id: 'agc', label: 'AGC', kind: 'select', group: 'Receive', options: this.model.agc === 'g90'
        ? [{ v: 0, label: 'Off' }, { v: 1, label: 'Fast' }, { v: 2, label: 'Slow' }, { v: 3, label: 'Auto' }] // G90 codes (Hamlib)
        : [{ v: 1, label: 'Fast' }, { v: 2, label: 'Mid' }, { v: 3, label: 'Slow' }] },
      { id: 'af', label: 'AF gain', kind: 'range', group: 'Receive', min: 0, max: 100, step: 1, unit: '%' },
      { id: 'sql', label: 'Squelch', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ v: n, label: `S${n}` }))], hint: 'Squelch, as the radio labels it. Keep it Off for digital modes' },
      { id: 'nb', label: 'NB', kind: 'toggle', group: 'Noise' },
      { id: 'atu', label: 'ATU', kind: 'toggle', group: 'Transmit', hint: 'The built-in antenna tuner in or out of line (Tune starts a tune)' },
      { id: 'lock', label: 'Dial lock', kind: 'toggle', group: 'Transmit' },
    ];
  }
  async readControls(): Promise<Record<string, number>> {
    const r = async (id: string, cmd: number, sub: number | undefined, map: (d: number[]) => number) => {
      try { this.hold(); this.ctl[id] = map(await this.link.read(cmd, sub)); } catch { /* not supported */ }
    };
    await r('pre', 0x16, 0x02, (d) => (d[0] ? 1 : 0));
    await r('agc', 0x16, 0x12, (d) => d[0] ?? 0);
    await r('nb', 0x16, 0x22, (d) => (d[0] ? 1 : 0));
    await r('lock', 0x16, 0x50, (d) => (d[0] ? 1 : 0));
    await r('att', 0x11, undefined, (d) => (d[0] ? 1 : 0));
    // Speed and tone are read once per connection: the G90's answers to these reads aren't reliable (seen on air
    // jumping to 50 WPM or 2 WPM off while the radio hadn't changed), so after that the panel shows what was last set.
    if (this.state.mode.startsWith('CW')) {
      const raw = (d: number[]) => { const bin = d.some((b) => (b & 0x0f) > 9 || b >> 4 > 9); return Math.min(255, bin ? (d[0] << 8) | d[1] : bcdToNum(d)); };
      if (this.ctl.wpm === undefined) await r('wpm', 0x14, 0x0c, (d) => 5 + Math.floor((raw(d) * 45) / 255));
      if (this.ctl.pitch === undefined) await r('pitch', 0x14, 0x09, (d) => Math.round((500 + Math.floor((raw(d) * 600) / 255)) / 10) * 10);
    }
    await r('sql', 0x14, 0x03, (d) => Math.min(9, Math.round(bcdToNum(d) / 25.5))); // G90: 0–255 in steps of 25.5 = Off, S1…S9 (checked on air)
    await r('atu', 0x1c, 0x01, (d) => (d[0] ? 1 : 0));
    await r('af', 0x14, 0x01, (d) => Math.round((bcdToNum(d) / 255) * 100));
    return { ...this.ctl };
  }
  async setControl(id: string, v: number): Promise<void> {
    this.hold(500);
    switch (id) {
      case 'pre': await this.link.set(0x16, [0x02, v ? 0x01 : 0x00]); break;
      case 'agc': await this.link.set(0x16, [0x12, v]); break;
      case 'nb': await this.link.set(0x16, [0x22, v ? 1 : 0]); break;
      case 'lock': await this.link.set(0x16, [0x50, v ? 1 : 0]); break;
      case 'af': await this.link.set(0x14, [0x01, ...numToBcd2(Math.round((v / 100) * 255))]); break;
      case 'wpm': await this.link.set(0x14, [0x0c, ...numToBcd2(Math.min(255, Math.ceil(((v - 5) * 255) / 45)))]); break; // the G90 rounds down
      case 'pitch': await this.link.set(0x14, [0x09, ...numToBcd2(Math.min(255, Math.ceil(((v - 500) * 255) / 600)))]); break;
      case 'sql': await this.link.set(0x14, [0x03, ...numToBcd2(Math.round(v * 25.5))]); break;
      case 'atu': await this.link.set(0x1c, [0x01, v ? 1 : 0]); break;
      case 'att': if ((this.ctl.att ?? 0) !== (v ? 1 : 0)) await this.link.set(0x11, [0x00]); break; // 0x11 toggles
      default: throw new Error(`Unknown control ${id}`);
    }
    this.ctl[id] = v;
  }
}
