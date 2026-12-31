// Yaesu "new CAT" driver: the FT-710, and through a model table the FT-891, FT-991/991A, FTDX10, FTDX101D/MP and
// FTX-1 (src/radio/yaesu-models.ts lists how they differ).
// Connect to the radio's "Enhanced COM port" (CAT-1). Default CAT-1 RATE is 38400 bps.
// Command formats follow Yaesu's CAT reference for the FT-710 / FTDX10 family.
import { pollFailLevel } from './pollfail';
import { defined, emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { YaesuAsciiLink } from './yaesu-ascii';
import { formatFtx1Power, interpCal, parseFtx1Power, YAESU_MODELS, type YaesuModel } from './yaesu-models';

const MODE_TO_CODE: Partial<Record<Mode, string>> = {
  LSB: '1', USB: '2', CW: '3', FM: '4', AM: '5', RTTY: '6', 'CW-R': '7',
  'DATA-L': '8', 'RTTY-R': '9', 'DATA-U': 'C',
};
const CODE_TO_MODE: Record<string, Mode> = {
  '1': 'LSB', '2': 'USB', '3': 'CW', '4': 'FM', '5': 'AM', '6': 'RTTY', '7': 'CW-R',
  '8': 'DATA-L', '9': 'RTTY-R', A: 'OTHER', B: 'FM', C: 'DATA-U', D: 'AM', E: 'OTHER', F: 'OTHER',
};

// Approximate meter calibrations (0..255 raw). Refine against your own radio later.
export function sMeterLabel(raw: number, S9 = 130): string {
  if (raw <= S9) return `S${Math.max(0, Math.min(9, Math.round((raw / S9) * 9)))}`;
  const over = Math.round(((raw - S9) / (255 - S9)) * 60 / 5) * 5;
  return over <= 0 ? 'S9' : `S9+${over}`;
}

/** Straight lines between calibration points (raw → value). */
function interp(points: [number, number][], raw: number): number {
  if (raw <= points[0][0]) return points[0][1] * (points[0][0] ? raw / points[0][0] : 1);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (raw <= x1) return y0 + ((raw - x0) / (x1 - x0)) * (y1 - y0);
  }
  const [xa, ya] = points[points.length - 2], [xb, yb] = points[points.length - 1];
  return yb + ((raw - xb) / (xb - xa)) * (yb - ya);
}
// The FT-710's meters aren't linear. Hamlib's FT-710 calibrations (rigs/yaesu/ft710.h, measured on real radios).
const SWR_POINTS: [number, number][] = [[0, 1.0], [26, 1.2], [52, 1.5], [89, 2.0], [126, 3.0], [173, 4.0], [236, 5.0], [255, 25]];
export function swrFromRaw(raw: number): number { return Math.min(25, interp(SWR_POINTS, raw)); }
/** RM5 (PO meter) raw → watts, measured on an FT-710 with a Surecom wattmeter (see yaesu-models.ts PO_710). */
const PO_POINTS: [number, number][] = [[0, 0], [32, 2.5], [64, 10.1], [97, 25.4], [137, 53.4], [193, 107.7]];
export function poWattsFromRaw(raw: number): number { return Math.max(0, Math.min(130, interp(PO_POINTS, raw))); }

/** Characters the FT-710 keyer memory accepts. Everything else is dropped. */
// Width tables (CAT SH 01–23 / 01–18), as in the FTDX10/FT-710 CAT reference.
const SSB_WIDTHS = [300, 400, 600, 850, 1100, 1200, 1500, 1650, 1800, 1950, 2100, 2250, 2400, 2450, 2500, 2600, 2700, 2800, 2900, 3000, 3200, 3500, 4000];
const CW_WIDTHS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 800, 1200, 1400, 1700, 2000, 2400, 3000];

export const sanitizeCw = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 /?.,=+\-]/g, '').replace(/\s+/g, ' ');

/** Duration of a CW string in ms at `wpm` (PARIS timing). */
export function cwDurationMs(text: string, wpm: number): number {
  const CODE: Record<string, string> = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
    K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
    U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----',
    '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..',
    '9': '----.', '/': '-..-.', '?': '..--..', '.': '.-.-.-', ',': '--..--', '=': '-...-', '+': '.-.-.', '-': '-....-',
  };
  const dit = 1200 / wpm;
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') { units += 4; continue; } // 7 total with the 3 after the previous char
    const c = CODE[ch];
    if (!c) continue;
    for (const el of c) units += (el === '.' ? 1 : 3) + 1;
    units += 2; // inter-character gap (3 total)
  }
  return units * dit;
}

export interface Ft710Options {
  pollMs?: number;
  cwMemorySlot?: 1 | 2 | 3 | 4 | 5; // keyer memory used as a buffer for keyboard CW
  /** Which Yaesu radio (default the FT-710). */
  model?: YaesuModel;
}

export { pollFailLevel };

export class Ft710 implements Radio {
  readonly caps: RadioCapabilities;
  readonly model: YaesuModel;
  /** FTX-1: which head is on (1 = Field head, tenths of a watt; 2 = SPA-1, watts). */
  private head: 1 | 2 = 1;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;

  private link: YaesuAsciiLink;
  private polling = false;
  private pollCount = 0;
  private holdPollUntil = 0;
  private cwAbort = false;
  private opts: Required<Omit<Ft710Options, 'model'>>;

  constructor(private transport: Transport, opts: Ft710Options = {}) {
    this.model = opts.model ?? YAESU_MODELS.ft710;
    this.caps = {
      modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'DATA-U', 'DATA-L', 'RTTY'],
      maxPowerW: this.model.maxW, minPowerW: this.model.minW, hasTuner: this.model.hasTuner, hasCwTextSend: true,
      bands: [...this.model.bands],
    };
    // Options passed as undefined ("use the default") must not replace the defaults: an undefined pollMs made the poll
    // loop wait NaN ms, i.e. not at all, flooding the radio with hundreds of commands a second and starving CW keying.
    const { model: _m, ...rest } = opts;
    this.opts = { pollMs: 200, cwMemorySlot: 5, ...defined(rest) };
    this.link = new YaesuAsciiLink(transport);
    this.link.onAnswer = (a) => this.parse(a);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => {
      this.polling = false;
      this.update({ connected: false });
      this.onLog?.('err', 'Radio disconnected');
    };
  }

  private update(p: Partial<RadioState>) {
    Object.assign(this.state, p);
    this.onState?.({ ...this.state });
  }

  private parse(a: string) {
    const cmd = a.slice(0, 2);
    const body = a.slice(2, -1);
    switch (cmd) {
      case 'ID': {
        const known = Object.values(YAESU_MODELS).find((m) => m.ids.includes(body));
        this.update({ model: known ? known.label : `Yaesu (ID ${body})` });
        if (known && known.id !== this.model.id) this.onLog?.('info', `The radio says it's an ${known.label}, but Settings has the ${this.model.label}: pick the right model in Settings → Radio`);
        break;
      }
      case 'FA':
        if (this.state.vfo === 'A') this.update({ freqHz: parseInt(body, 10) });
        break;
      case 'FB':
        if (this.state.vfo === 'B') this.update({ freqHz: parseInt(body, 10) });
        break;
      case 'IF': { // IF + P1(3, or 5 on the FTX-1) + freq(9) + clar(5) + rxclar + txclar + mode + ...
        const o = this.model.ifP1;
        if (body.length >= o + 17 && performance.now() >= this.holdPollUntil) { // ignore answers queued before a set
          const freq = parseInt(body.slice(o, o + 9), 10);
          const mode = CODE_TO_MODE[body[o + 16]] ?? 'OTHER';
          this.update({ ...(this.state.vfo === 'A' && freq ? { freqHz: freq } : {}), mode });
          if (this.model.clar !== 'cf') {
            this.ctl.clar = parseInt(body.slice(o + 9, o + 14), 10) || 0;
            this.ctl.rit = body[o + 14] === '1' ? 1 : 0;
            this.ctl.xit = body[o + 15] === '1' ? 1 : 0;
          }
        }
        break;
      }
      case 'MD':
        if (body.length >= 2 && performance.now() >= this.holdPollUntil) this.update({ mode: CODE_TO_MODE[body[1]] ?? 'OTHER' });
        break;
      case 'TX':
        this.update({ tx: body !== '0' });
        break;
      case 'PC':
        if (this.model.power === 'ftx1') {
          const p = parseFtx1Power(body);
          if (p) {
            if (p.head !== this.head) { this.head = p.head; this.caps.maxPowerW = p.head === 2 ? 100 : 10; this.caps.minPowerW = p.head === 2 ? 5 : 0.5; }
            this.update({ powerW: p.watts });
          }
        } else this.update({ powerW: parseInt(body, 10) });
        break;
      case 'FT': // FT-991: TX VFO (0 = A, 1 = B): split when transmitting on B
        if (this.model.split === 'ft' && body) this.update({ split: body === '1' });
        break;
      case 'VS':
        this.update({ vfo: body === '1' ? 'B' : 'A' });
        break;
      case 'KS':
        this.update({ keySpeedWpm: parseInt(body, 10) });
        break;
      case 'ST':
        if (body) this.update({ split: body !== '0' });
        break;
      case 'KP': { // CW pitch: 00–75 = 300–1050 Hz in 10 Hz steps
        const n = parseInt(body, 10);
        if (!Number.isNaN(n) && n >= 0 && n <= 75) this.update({ cwPitchHz: 300 + n * 10 });
        break;
      }
      case 'SM': {
        const raw = parseInt(body.slice(1, 4), 10);
        if (!Number.isNaN(raw)) this.update({ sMeter: raw / 255, sLabel: sMeterLabel(raw, this.model.s9) });
        break;
      }
      case 'RM': {
        const meter = body[0];
        const raw = parseInt(body.slice(1, 4), 10);
        if (Number.isNaN(raw)) break;
        if (meter === '5') {
          if (this.model.po.length) {
            const w = Math.max(0, Math.min(this.caps.maxPowerW * 1.3, interpCal(this.model.po, raw)));
            this.update({ poMeter: Math.min(1, w / this.caps.maxPowerW), poWatts: Math.round(w * 10) / 10, poRaw: raw });
          } else this.update({ poMeter: raw / 255, poRaw: raw });
        }
        // VDD: Hamlib's calibration for the model (FT-710: 192 = 13.8 V, linear from 0).
        if (meter === '8' && this.model.vd.length) this.update({ supplyV: Math.round(interpCal(this.model.vd, raw) * 10) / 10 });
        if (meter === '6') {
          const swr = swrFromRaw(raw);
          this.update({ swrMeter: raw / 255, swrLabel: swr >= 9.9 ? '∞' : swr.toFixed(1) });
        }
        break;
      }
    }
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    // The radio may have a partial command buffered; a bare ';' clears it.
    await this.link.send(';');
    let id = '';
    for (let i = 0; i < 3 && !id; i++) {
      try { id = await this.link.query('ID;'); } catch { /* retry */ }
    }
    if (!id) {
      await this.transport.close();
      throw new Error('No reply from the radio. Check you picked the Enhanced COM port and that CAT-1 RATE matches the baud rate.');
    }
    await this.link.send('AI0;'); // we poll; auto-info would only add noise
    for (const q of [...(this.model.vs ? ['VS;'] : []), 'IF;', 'PC;', 'KS;', 'KP;', 'TX;']) {
      try { await this.link.query(q); } catch (e) { this.onLog?.('err', (e as Error).message); }
    }
    if (this.state.vfo === 'B') { try { await this.link.query('FB;'); } catch { /* ignore */ } }
    this.update({ connected: true });
    this.polling = true;
    void this.pollLoop();
  }

  private async pollLoop() {
    while (this.polling) {
      const t0 = performance.now();
      if (t0 >= this.holdPollUntil) {
        try {
          this.pollCount++;
          await this.link.query('IF;');
          if (this.state.vfo === 'B') await this.link.query('FB;');
          await this.link.query('TX;');
          if (this.state.tx) {
            await this.link.query('RM5;', 'RM5');
            await this.link.query('RM6;', 'RM6');
          } else {
            await this.link.query('SM0;', 'SM');
          }
          if (this.pollCount % 10 === 0) {
            await this.link.query('PC;');
            if (this.model.vs) await this.link.query('VS;');
            if (this.model.vd.length) await this.link.query('RM8;', 'RM8');
            if (this.model.split === 'ft') await this.link.query('FT;', 'FT'); else await this.link.query('ST;', 'ST');
          }
          if (this.pollCount % 25 === 0) await this.link.query('KS;');
          this.pollFails = 0;
        } catch (e) {
          if (this.polling) { this.onLog?.(pollFailLevel(++this.pollFails), (e as Error).message); }
        }
      }
      const wait = Math.max(20, this.opts.pollMs - (performance.now() - t0));
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  /** Polls in a row that failed (a rejected or unanswered query). */
  private pollFails = 0;
  /** Avoid a poll answer overwriting the UI right after the user changes something. */
  private hold(ms = 250) { this.holdPollUntil = performance.now() + ms; }

  async disconnect(): Promise<void> {
    this.polling = false;
    this.cwAbort = true;
    try { if (this.state.tx) await this.link.send('TX0;'); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number): Promise<void> {
    hz = Math.round(Math.max(30_000, Math.min(75_000_000, hz)));
    this.hold();
    this.update({ freqHz: hz });
    const cmd = this.state.vfo === 'B' ? 'FB' : 'FA';
    await this.link.send(`${cmd}${String(hz).padStart(9, '0')};`, true);
  }

  async setMode(m: Mode): Promise<void> {
    const code = MODE_TO_CODE[m];
    if (!code) throw new Error(`Mode ${m} not supported on the ${this.model.label}`);
    this.hold();
    this.update({ mode: m });
    await this.link.send(`MD0${code};`, true);
  }

  async setPtt(on: boolean): Promise<void> {
    if (!on) this.cwAbort = true;
    await this.link.send(on ? 'TX1;' : 'TX0;', true);
    this.update({ tx: on });
  }

  async setPower(w: number): Promise<void> {
    if (this.model.power === 'ftx1') {
      w = Math.max(this.caps.minPowerW, Math.min(this.caps.maxPowerW, this.head === 1 ? Math.round(w * 10) / 10 : Math.round(w)));
      this.update({ powerW: w });
      await this.link.send(formatFtx1Power(this.head, w));
      return;
    }
    w = Math.round(Math.max(this.caps.minPowerW, Math.min(this.caps.maxPowerW, w)));
    this.update({ powerW: w });
    await this.link.send(`PC${String(w).padStart(3, '0')};`);
  }

  async selectVfo(v: 'A' | 'B'): Promise<void> {
    if (!this.model.vs && v === 'B') throw new Error(`The ${this.model.label} can't switch VFOs over CAT: DitDahDeck stays on VFO-A`);
    await this.link.send(`VS${v === 'B' ? 1 : 0};`);
    this.update({ vfo: v });
    await this.link.query(v === 'B' ? 'FB;' : 'FA;');
  }

  async swapVfo(): Promise<void> {
    await this.link.send('SV;');
    await this.link.query(this.state.vfo === 'B' ? 'FB;' : 'FA;');
  }

  async readPower(): Promise<void> { await this.link.query('PC;', 'PC'); }

  /**
   * The radio's TX TIME OUT TIMER (OPERATION SETTING → GENERAL), FT-710 only: EX menu P1=03 P2=01 P3=15, two digits,
   * 00 = OFF, 01–30 minutes (Yaesu FT-710 CAT Operation Reference Manual, Table 2). Other Yaesu models number their
   * menus differently, so they aren't touched.
   */
  static readonly TOT_EX = 'EX030115';
  async readTxTimeout(): Promise<number | null> {
    if (this.model.id !== 'ft710') return null;
    const r = await this.link.query(`${Ft710.TOT_EX};`, 'EX').catch(() => '');
    const m = new RegExp(`^${Ft710.TOT_EX}(\\d{2});?$`).exec(r.trim());
    return m ? Number(m[1]) : null;
  }
  async setTxTimeout(min: number): Promise<void> {
    if (this.model.id !== 'ft710') throw new Error('Only the FT-710\'s time-out timer is known');
    const v = Math.max(0, Math.min(30, Math.round(min)));
    await this.link.send(`${Ft710.TOT_EX}${String(v).padStart(2, '0')};`);
    const back = await this.readTxTimeout();
    if (back !== v) throw new Error(`The radio didn't take it (it reads ${back ?? 'nothing'})`);
  }

  async tune(): Promise<void> {
    // Internal tuner: start tuning. The FT-710 uses AC003 (AC002 is the FTDX10/FT-991 code; the FT-710 ignores it).
    await this.link.send(this.model.tune);
  }

  /** CW pitch (Hz): KP 00–75 = 300–1050 Hz in 10 Hz steps. */
  async setCwPitch(hz: number): Promise<void> {
    const n = Math.round((Math.max(300, Math.min(1050, hz)) - 300) / 10);
    this.update({ cwPitchHz: 300 + n * 10 });
    await this.link.send(`KP${String(n).padStart(2, '0')};`);
  }

  /** Receive filter width (Hz): the nearest width in the table for the current mode (SH0). */
  async setFilterHz(hz: number): Promise<void> {
    if (!this.model.family710) return; // other models have their own width tables
    const m = this.state.mode;
    if (m === 'AM' || m === 'FM') return;
    const table = m.startsWith('CW') || m.startsWith('RTTY') ? CW_WIDTHS : SSB_WIDTHS;
    let best = 0;
    table.forEach((w, i) => { if (Math.abs(w - hz) < Math.abs(table[best] - hz)) best = i; });
    await this.setControl('width', best + 1);
  }

  async setKeySpeed(wpm: number): Promise<void> {
    wpm = Math.round(Math.max(4, Math.min(60, wpm)));
    this.update({ keySpeedWpm: wpm });
    await this.link.send(`KS${String(wpm).padStart(3, '0')};`);
  }

  /**
   * Keyboard CW: load text into a keyer memory (KM) and play it (KY), 49 characters at a time.
   * Yaesu details (same as the FT-891/FTDX10 family):
   *  - KM text must end with "}" (the memory's end mark).
   *  - KY1–5 are not the text memories: memory n plays with KY(5+n), i.e. KY6…KYA.
   *  - The memory must be set to TEXT (not MESSAGE) in the radio's keyer menu, or KM is refused.
   *  - The radio only transmits it in CW mode with break-in on, so DitDahDeck turns BK-IN on.
   */
  /** After DTR/RTS keying (or Stop): make sure the radio is back on receive. */
  async endLineKeying(): Promise<void> {
    try { if ((await this.link.query('TX;')) !== 'TX0;') { await this.link.send('TX0;'); this.onLog?.('info', 'Sent TX0 to return the radio to receive'); } }
    catch { try { await this.link.send('TX0;'); } catch { /* ignore */ } }
  }
  /** Before DitDahDeck keys DTR/RTS itself: CW mode check and break-in on. */
  async prepareLineKeying(): Promise<void> {
    if (!this.state.mode.startsWith('CW')) throw new Error('Put the radio in CW mode to send CW');
    try {
      const bi = await this.link.query('BI;');
      if (bi !== 'BI1;') { await this.link.send('BI1;'); this.onLog?.('info', 'Turned break-in (BK-IN) on for CW keying'); }
    } catch { /* carry on */ }
  }
  async sendCw(text: string): Promise<void> {
    const clean = sanitizeCw(text).trim();
    if (!clean) return;
    if (!this.state.mode.startsWith('CW')) throw new Error('Put the radio in CW mode to send CW');
    this.cwAbort = false;
    const wpm = this.state.keySpeedWpm ?? 20;
    const slot = this.opts.cwMemorySlot;
    const play = `KY${'6789A'[slot - 1]};`;
    const chunks: string[] = [];
    let rest = clean;
    while (rest.length) {
      let cut = rest.length <= 49 ? rest.length : rest.lastIndexOf(' ', 49);
      if (cut <= 0) cut = 49;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    try {
      const bi = await this.link.query('BI;');
      if (bi !== 'BI1;') { await this.link.send('BI1;'); this.onLog?.('info', 'Turned break-in (BK-IN) on for keyboard CW'); }
    } catch { /* older firmware: carry on */ }
    for (const chunk of chunks) {
      if (this.cwAbort) break;
      await this.link.send(`KM${slot}${chunk}};`);
      // Read the memory back. If the memory is set to MESSAGE the radio answers "?" to the KM write (which may
      // land on whichever request is waiting) and the memory won't hold our text, so check the contents.
      const refused = `The ${this.model.label} didn't accept the text into CW memory ${slot}. On the radio, set CW memory ${slot} to TEXT (CW SETTING → KEYER), then try again.`;
      let back = '';
      try { back = await this.link.query(`KM${slot};`); } catch { /* a "?" for the write can land here */ }
      if (!back) { try { back = await this.link.query(`KM${slot};`); } catch { throw new Error(refused); } }
      const stored = back.slice(3).replace(/[};]+$/, '').trim();
      if (!stored || !chunk.startsWith(stored.slice(0, Math.min(10, chunk.length)))) {
        this.onLog?.('err', `CW memory ${slot} reads back as "${back}"`);
        throw new Error(refused);
      }
      await this.link.send(play);
      await new Promise((r) => setTimeout(r, cwDurationMs(chunk, wpm) + 150));
    }
  }

  // ---------------- Rig panel controls (FT-710 / FTDX10 CAT) ----------------
  private ctl: Record<string, number> = {};
  /** The radio answers SD (break-in delay) with a step number (00 = 30 ms … 33 = 3000 ms), not milliseconds. */
  private sdCode = false;
  private sdDigits = 0;
  controls(): RigControl[] {
    if (!this.model.family710) return this.basicControls();
    const m = this.state.mode;
    const cwLike = m.startsWith('CW') || m.startsWith('RTTY');
    const widths = cwLike ? CW_WIDTHS : SSB_WIDTHS;
    const out: RigControl[] = [];
    // CW mode: the radio's own keyer and break-in settings (FT-710 / FTDX10 CAT: KR, BI, KS, KP, SD, ML).
    if (m.startsWith('CW')) out.push(
      { id: 'keyer', label: 'Keyer', kind: 'toggle', group: 'CW', hint: 'The radio\'s electronic keyer (for a paddle on its KEY jack)' },
      { id: 'bkin', label: 'BK-IN', kind: 'toggle', group: 'CW', hint: 'Break-in: keying transmits by itself (needed for CW sent from DitDahDeck)' },
      { id: 'wpm', label: 'Speed', kind: 'range', group: 'CW', min: 4, max: 60, step: 1, unit: 'WPM', hint: 'The radio\'s keyer speed (also used for CW sent from DitDahDeck)' },
      { id: 'pitch', label: 'Pitch', kind: 'range', group: 'CW', min: 300, max: 1050, step: 10, unit: 'Hz', hint: 'CW pitch: sidetone and receive offset' },
      { id: 'bkdelay', label: 'BK delay', kind: 'range', group: 'CW', min: 30, max: 3000, step: 10, unit: 'ms', hint: 'How long the radio stays in transmit after the last element (semi break-in)' },
      { id: 'moni', label: 'MONI', kind: 'toggle', group: 'CW', hint: 'Transmit monitor' },
      { id: 'monil', label: 'MONI level', kind: 'range', group: 'CW', min: 0, max: 100, step: 1 },
    );
    out.push(
      { id: 'pre', label: 'Preamp', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'IPO' }, { v: 1, label: 'AMP 1' }, { v: 2, label: 'AMP 2' }] },
      { id: 'att', label: 'ATT', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: '6 dB' }, { v: 2, label: '12 dB' }, { v: 3, label: '18 dB' }] },
      { id: 'agc', label: 'AGC', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'Fast' }, { v: 2, label: 'Mid' }, { v: 3, label: 'Slow' }, { v: 4, label: 'Auto' }] },
    );
    if (m !== 'AM' && m !== 'FM') {
      out.push(
        { id: 'width', label: 'Width', kind: 'select', group: 'Filter', options: [{ v: 0, label: 'Default' }, ...widths.map((hz, i) => ({ v: i + 1, label: `${hz} Hz` }))] },
        { id: 'shift', label: 'Shift', kind: 'range', group: 'Filter', min: -1200, max: 1200, step: 20, unit: 'Hz' },
        { id: 'narrow', label: 'Narrow', kind: 'toggle', group: 'Filter' },
        { id: 'contour', label: 'Contour', kind: 'toggle', group: 'Filter' },
      );
      if (cwLike) out.push({ id: 'apf', label: 'APF', kind: 'toggle', group: 'Filter', hint: 'Audio peak filter (CW)' });
    }
    out.push(
      { id: 'nb', label: 'NB', kind: 'toggle', group: 'Noise' },
      { id: 'nbl', label: 'NB level', kind: 'range', group: 'Noise', min: 0, max: 10, step: 1 },
      { id: 'nr', label: 'DNR', kind: 'toggle', group: 'Noise' },
      { id: 'nrl', label: 'DNR level', kind: 'range', group: 'Noise', min: 1, max: 15, step: 1 },
      { id: 'dnf', label: 'Auto notch', kind: 'toggle', group: 'Noise' },
      { id: 'notch', label: 'Notch', kind: 'toggle', group: 'Noise' },
      { id: 'notchf', label: 'Notch freq', kind: 'range', group: 'Noise', min: 10, max: 3200, step: 10, unit: 'Hz' },
      { id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' },
      { id: 'rit', label: 'RIT', kind: 'toggle', group: 'Transmit' },
      { id: 'xit', label: 'XIT', kind: 'toggle', group: 'Transmit' },
      { id: 'clar', label: 'Clarifier', kind: 'range', group: 'Transmit', min: -2000, max: 2000, step: 10, unit: 'Hz' },
      { id: 'clarclr', label: 'Clear', kind: 'button', group: 'Transmit' },
    );
    return out;
  }

  /** FT-891, FT-991 and FTX-1: the controls whose commands are the same as the FT-710's. */
  private basicControls(): RigControl[] {
    const out: RigControl[] = [
      { id: 'pre', label: 'Preamp', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'IPO' }, { v: 1, label: 'AMP 1' }, ...(this.model.id === 'ft891' ? [] : [{ v: 2, label: 'AMP 2' }])] },
      { id: 'att', label: 'ATT', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'On' }] },
      { id: 'agc', label: 'AGC', kind: 'select', group: 'Receive', options: [{ v: 0, label: 'Off' }, { v: 1, label: 'Fast' }, { v: 2, label: 'Mid' }, { v: 3, label: 'Slow' }, { v: 4, label: 'Auto' }] },
      { id: 'nb', label: 'NB', kind: 'toggle', group: 'Noise' },
      { id: 'nr', label: 'DNR', kind: 'toggle', group: 'Noise' },
      { id: 'dnf', label: 'Auto notch', kind: 'toggle', group: 'Noise' },
      { id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' },
    ];
    if (this.model.clar !== 'rc') out.push({ id: 'rit', label: 'RIT', kind: 'toggle', group: 'Transmit' }, { id: 'xit', label: 'XIT', kind: 'toggle', group: 'Transmit' });
    out.push(
      { id: 'clar', label: 'Clarifier', kind: 'range', group: 'Transmit', min: -2000, max: 2000, step: 10, unit: 'Hz', ...(this.model.clar === 'rc' ? { hint: 'Turn the clarifier on at the radio: the FT-891 can only set its offset over CAT' } : {}) },
      { id: 'clarclr', label: 'Clear', kind: 'button', group: 'Transmit' },
    );
    return out;
  }

  async readControls(): Promise<Record<string, number>> {
    const q = async (cmd: string, prefix: string, parse: (body: string) => number, id: string) => {
      try { const a = await this.link.query(cmd, prefix); this.ctl[id] = parse(a.slice(prefix.length, -1)); } catch { /* not supported */ }
    };
    const n = (b: string) => parseInt(b, 10);
    if (this.model.family710 && this.state.mode.startsWith('CW')) {
      await q('KR;', 'KR', n, 'keyer');
      await q('BI;', 'BI', n, 'bkin');
      await q('KS;', 'KS', n, 'wpm');
      await q('KP;', 'KP', (b) => 300 + n(b) * 10, 'pitch');
      await q('SD;', 'SD', (b) => { this.sdDigits = b.length; this.sdCode = b.length <= 2 || n(b) < 30; return this.sdCode ? sdCodeToMs(n(b)) : n(b); }, 'bkdelay');
      await q('ML0;', 'ML0', (b) => (n(b) ? 1 : 0), 'moni');
      await q('ML1;', 'ML1', n, 'monil');
    }
    await q('PA0;', 'PA0', n, 'pre');
    await q('RA0;', 'RA0', n, 'att');
    await q('GT0;', 'GT0', (b) => { const v = n(b); return v >= 4 ? 4 : v; }, 'agc');
    await q('SH0;', 'SH0', (b) => n(b.slice(-2)), 'width');
    await q('IS0;', 'IS0', (b) => n(b.slice(-5).replace('+', '')), 'shift');
    await q('NA0;', 'NA0', n, 'narrow');
    await q('CO00;', 'CO00', (b) => n(b), 'contour');
    await q('CO02;', 'CO02', (b) => n(b), 'apf');
    await q('NB0;', 'NB0', n, 'nb');
    await q('NL0;', 'NL0', n, 'nbl');
    await q('NR0;', 'NR0', n, 'nr');
    await q('RL0;', 'RL0', n, 'nrl');
    await q('BC0;', 'BC0', n, 'dnf');
    await q('BP00;', 'BP00', n, 'notch');
    await q('BP01;', 'BP01', (b) => n(b) * 10, 'notchf');
    if (this.model.split === 'ft') { await q('FT;', 'FT', (b) => (b === '1' ? 1 : 0), 'split'); return this.readClarFromIf(); }
    await q('ST;', 'ST', (b) => (n(b) ? 1 : 0), 'split');
    if (this.model.clar !== 'cf') return this.readClarFromIf();
    // RIT and XIT: the FT-710 has no RT/XT commands; both are the clarifier's RX/TX switches (CF000 → CF000 r x 000).
    try {
      const a = await this.link.query('CF000;', 'CF000');
      const b = a.slice(5, -1);
      this.ctl.rit = b[0] === '1' ? 1 : 0;
      this.ctl.xit = b[1] === '1' ? 1 : 0;
    } catch { /* not supported */ }
    await q('CF001;', 'CF001', (b) => n(b), 'clar');
    return { ...this.ctl };
  }

  /** RIT/XIT state and the clarifier offset from the IF answer (radios without the CF command). */
  private async readClarFromIf(): Promise<Record<string, number>> {
    try { await this.link.query('IF;'); } catch { /* keep what we have */ }
    return { ...this.ctl };
  }

  async setControl(id: string, v: number): Promise<void> {
    const d = (x: number, w: number) => String(Math.round(Math.abs(x))).padStart(w, '0');
    const sgn = (x: number) => (x < 0 ? '-' : '+');
    const cmd: Record<string, () => string> = {
      pre: () => `PA0${d(v, 1)};`, att: () => `RA0${d(v, 1)};`, agc: () => `GT0${d(v, 1)};`,
      width: () => `SH00${d(v, 2)};`, shift: () => `IS00${sgn(v)}${d(v, 4)};`, narrow: () => `NA0${v ? 1 : 0};`,
      contour: () => `CO00${d(v ? 1 : 0, 4)};`, apf: () => `CO02${d(v ? 1 : 0, 4)};`,
      nb: () => `NB0${v ? 1 : 0};`, nbl: () => `NL0${d(v, 3)};`, nr: () => `NR0${v ? 1 : 0};`, nrl: () => `RL0${d(Math.max(1, v), 2)};`,
      dnf: () => `BC0${v ? 1 : 0};`, notch: () => `BP00${d(v ? 1 : 0, 3)};`, notchf: () => `BP01${d(Math.max(1, Math.round(v / 10)), 3)};`,
      split: () => `ST${v ? 1 : 0};`,
      rit: () => `CF000${v ? 1 : 0}${this.ctl.xit ? 1 : 0}000;`, xit: () => `CF000${this.ctl.rit ? 1 : 0}${v ? 1 : 0}000;`,
      clar: () => `CF001${sgn(v)}${d(v, 4)};`, clarclr: () => 'RC;',
      keyer: () => `KR${v ? 1 : 0};`, bkin: () => `BI${v ? 1 : 0};`,
      bkdelay: () => (this.sdCode ? `SD${d(sdMsToCode(v), this.sdDigits || 2)};` : `SD${d(Math.max(30, Math.min(3000, v)), 4)};`),
      moni: () => `ML0${d(v ? 1 : 0, 3)};`, monil: () => `ML1${d(Math.max(0, Math.min(100, v)), 3)};`,
    };
    // Speed and pitch go through the usual setters, so DitDahDeck's own CW speed and pitch follow.
    if (id === 'wpm') { this.ctl.wpm = Math.round(v); return this.setKeySpeed(v); }
    if (id === 'pitch') { this.ctl.pitch = v; return this.setCwPitch(v); }
    if (this.model.split === 'ft') cmd.split = () => (v ? 'FT3;' : 'FT2;');
    if (this.model.clar !== 'cf') {
      // RT/XT switches (not on the FT-891), offset with RC (clear) then RU/RD (up/down from zero)
      cmd.rit = () => `RT${v ? 1 : 0};`;
      cmd.xit = () => `XT${v ? 1 : 0};`;
      cmd.clar = () => (Math.round(v) === 0 ? 'RC;' : `RC;${v < 0 ? 'RD' : 'RU'}${d(v, 4)};`);
    }
    const c = cmd[id];
    if (!c) throw new Error(`Unknown control ${id}`);
    this.hold();
    await this.link.send(c());
    this.ctl[id] = id === 'clarclr' ? 0 : v;
    if (id === 'split') this.update({ split: !!v });
    if (id === 'clarclr') this.ctl.clar = 0;
  }

  /** Voice keyer: play the radio's DVS memory (recorded from the mic on the radio). PB0n; / PB00; */
  async playVoice(channel: number): Promise<void> {
    if (channel < 1 || channel > 5) throw new Error('Voice memory must be 1–5');
    await this.link.send(`PB0${channel};`);
  }
  async stopVoice(): Promise<void> { await this.link.send('PB00;'); }

  stopCw() { this.cwAbort = true; }
}

/** Break-in delay steps of the FT-710 / FTDX10 / FTDX101 SD command: 00 = 30 ms, 01 = 50, 02–06 = 100–300 in 50s,
 *  then 100 ms steps up to 33 = 3000 ms. */
export function sdCodeToMs(c: number): number {
  if (c <= 0) return 30;
  if (c === 1) return 50;
  if (c <= 6) return 100 + (c - 2) * 50;
  return Math.min(3000, 300 + (c - 6) * 100);
}
export function sdMsToCode(ms: number): number {
  let best = 0;
  for (let c = 0; c <= 33; c++) if (Math.abs(sdCodeToMs(c) - ms) < Math.abs(sdCodeToMs(best) - ms)) best = c;
  return best;
}
