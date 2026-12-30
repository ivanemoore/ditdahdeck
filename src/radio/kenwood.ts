// Kenwood and Elecraft driver: the TS-480, TS-590S/SG, TS-890S, TS-990S, and the Elecraft KX2, KX3, K3/K3S and K4.
// They all speak Kenwood-style CAT ("FA00014074000;", ';' terminated, "?;" on error), the same family the QMX and
// (tr)uSDX drivers use. The differences, from each radio's PC command reference (as Hamlib implements them):
//  - ID: TS-480 020, TS-590S 021, TS-990S 022, TS-590SG 023, TS-890S 024. Elecraft radios answer 017 (the TS-570's)
//    and tell themselves apart by "OM;" (its last two characters: 01 KX2, 02 KX3; R = K3S) and "K4;".
//  - Data modes: TS-590/890 USB + "DA1;", TS-990 its own mode letters ("OM0D;" = USB-DATA), Elecraft DATA ("MD6;") with
//    sub-mode "DT0;" (DATA A). The TS-480 has no data mode: USB with the audio from the rear jack.
//  - Transmit: "TX;" / "RX;"; "TX1;" sends the data (USB or rear) audio on the TS-590/890/990.
//  - Power "PCnnn;" in watts. Keyer text "KY" + up to 24 characters (the TS-590 wants them right-aligned in 24, the
//    TS-890/990 take "KY2" + text, Elecraft "KY " + text), with "KY;" answering 1 while the buffer is full.
//  - Tuner: "AC111;" on the Kenwoods; the Elecrafts tap their ATU button ("SWT19;" K3, "SWT44;" KX3, "SWT20;" KX2, "SW40;" K4).
import { pollFailLevel } from './pollfail';
import { cwDurationMs } from './ft710';
import { parseQmxIf } from './qmx';
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { YaesuAsciiLink } from './yaesu-ascii';

const HF = ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10'];

export type KenwoodId = 'ts480' | 'ts590' | 'ts890' | 'ts990' | 'kx2' | 'kx3' | 'k3' | 'k4';

export interface KenwoodModel {
  id: KenwoodId;
  label: string;
  maker: 'Kenwood' | 'Elecraft';
  /** What "ID;" answers. */
  ids: string[];
  bands: string[];
  maxW: number;
  minW: number;
  /** How the radio does the data modes. */
  data: 'none' | 'da' | 'om' | 'dt';
  /** "TX1;" sends the data audio. */
  txData: boolean;
  /** How "KY" takes its text. */
  ky: 'pad' | 'right' | 'ky2' | 'space';
  /** Starts the antenna tuner; null when it has none (or none known over CAT). */
  tune: string | null;
  /** S-meter: the raw numbers that are S0 and S9, and the top of its scale. */
  s0: number; s9: number; sTop: number; sTopDb: number;
  /** USB sound card built in. */
  usbAudio: boolean;
  note: string;
}

const KW_NOTE = (usb: string) => `${usb} Set the PC (CAT) baud in the menu to match, and turn off any RTS/CTS handshake setting. For FT8 set the DATA mode audio input to USB (the radio's menu calls it "USB audio" or "ACC2/USB").`;

export const KENWOOD_MODELS: Record<KenwoodId, KenwoodModel> = {
  ts480: {
    id: 'ts480', label: 'Kenwood TS-480', maker: 'Kenwood', ids: ['020'], bands: [...HF, '6'], maxW: 100, minW: 5,
    data: 'none', txData: false, ky: 'pad', tune: 'AC111;', s0: 0, s9: 11, sTop: 20, sTopDb: 60, usbAudio: false,
    note: 'CAT is the rear RS-232 port (a USB serial adapter on a computer or phone), 9600 to 57600 baud. It has no USB sound card: FT8 needs an interface such as a Digirig on the ACC2 or mic jack. The tuner works on the TS-480SAT. (The TS-480 has no data mode: FT8 uses USB.)',
  },
  ts590: {
    id: 'ts590', label: 'Kenwood TS-590S / TS-590SG', maker: 'Kenwood', ids: ['021', '023'], bands: [...HF, '6'], maxW: 100, minW: 5,
    data: 'da', txData: true, ky: 'right', tune: 'AC111;', s0: 0, s9: 15, sTop: 30, sTopDb: 60, usbAudio: true,
    note: KW_NOTE('One USB cable gives CAT and a sound card (install Kenwood\'s USB driver on Windows; 115200 baud).'),
  },
  ts890: {
    id: 'ts890', label: 'Kenwood TS-890S', maker: 'Kenwood', ids: ['024'], bands: [...HF, '6'], maxW: 100, minW: 5,
    data: 'da', txData: true, ky: 'ky2', tune: 'AC111;', s0: 0, s9: 35, sTop: 70, sTopDb: 60, usbAudio: true,
    note: KW_NOTE('One USB cable gives CAT and a sound card (Kenwood\'s "Virtual COM" driver on Windows; 115200 baud).'),
  },
  ts990: {
    id: 'ts990', label: 'Kenwood TS-990S', maker: 'Kenwood', ids: ['022'], bands: [...HF, '6'], maxW: 200, minW: 5,
    data: 'om', txData: true, ky: 'ky2', tune: 'AC111;', s0: 0, s9: 35, sTop: 70, sTopDb: 60, usbAudio: true,
    note: KW_NOTE('Use the USB port for CAT and the sound card (115200 baud). DitDahDeck works the MAIN band.'),
  },
  kx2: {
    id: 'kx2', label: 'Elecraft KX2', maker: 'Elecraft', ids: ['017'], bands: ['80', '60', '40', '30', '20', '17', '15', '12', '10'], maxW: 12, minW: 0,
    data: 'dt', txData: false, ky: 'space', tune: 'SWT20;', s0: 0, s9: 6, sTop: 15, sTopDb: 60, usbAudio: false,
    note: 'CAT through the KXUSB cable on the ACC jack (38400 baud by default). No USB sound card: for FT8 connect the PHONES and MIC jacks to an interface, and use DATA A mode (DitDahDeck picks it).',
  },
  kx3: {
    id: 'kx3', label: 'Elecraft KX3', maker: 'Elecraft', ids: ['017'], bands: [...HF, '6'], maxW: 15, minW: 0,
    data: 'dt', txData: false, ky: 'space', tune: 'SWT44;', s0: 0, s9: 6, sTop: 15, sTopDb: 60, usbAudio: false,
    note: 'CAT through the KXUSB cable on the ACC1 jack (38400 baud by default). No USB sound card: for FT8 connect the PHONES and MIC jacks to an interface, and use DATA A mode (DitDahDeck picks it).',
  },
  k3: {
    id: 'k3', label: 'Elecraft K3 / K3S', maker: 'Elecraft', ids: ['017'], bands: [...HF, '6'], maxW: 100, minW: 0,
    data: 'dt', txData: false, ky: 'space', tune: 'SWT19;', s0: 0, s9: 6, sTop: 15, sTopDb: 60, usbAudio: false,
    note: 'CAT through the RS-232 port or the K3S\'s USB port (38400 baud by default). The K3S has a USB sound card (set LIN IN to SOUNDCD); the K3 needs its LINE IN/OUT jacks on an interface. DitDahDeck uses DATA A for FT8.',
  },
  k4: {
    id: 'k4', label: 'Elecraft K4', maker: 'Elecraft', ids: ['017'], bands: [...HF, '6'], maxW: 100, minW: 0,
    data: 'dt', txData: false, ky: 'space', tune: 'SW40;', s0: 0, s9: 6, sTop: 15, sTopDb: 60, usbAudio: true,
    note: 'One USB cable gives CAT and a sound card (115200 baud). DitDahDeck uses DATA A for FT8.',
  },
};

export const isKenwoodFamily = (id: string): id is KenwoodId => id in KENWOOD_MODELS;
export const kenwoodModel = (id: string) => KENWOOD_MODELS[isKenwoodFamily(id) ? id : 'ts590'];

/** Which Elecraft an "OM;" answer (and "K4;", when it answered) names. */
export function elecraftFromOm(om: string, k4 = false): KenwoodId {
  const body = om.replace(/^OM/, '').replace(/;$/, '');
  if (k4 || /4/.test(body.slice(0, -2)) && /S/.test(body)) return 'k4';
  const tail = body.trimEnd().slice(-2);
  if (tail === '01') return 'kx2';
  if (tail === '02') return 'kx3';
  return 'k3';
}

/** Kenwood mode numbers (and the TS-990's letters). */
const CODE_TO_MODE: Record<string, Mode> = { '1': 'LSB', '2': 'USB', '3': 'CW', '4': 'FM', '5': 'AM', '6': 'RTTY', '7': 'CW-R', '9': 'RTTY-R', C: 'DATA-L', D: 'DATA-U', G: 'DATA-L', H: 'DATA-U', K: 'DATA-L', L: 'DATA-U' };
const MODE_TO_CODE: Partial<Record<Mode, string>> = { LSB: '1', USB: '2', CW: '3', FM: '4', AM: '5', RTTY: '6', 'CW-R': '7', 'RTTY-R': '9' };

/** The KY command for a chunk of text (up to 24 characters). */
export function kyCommand(style: KenwoodModel['ky'], text: string): string {
  const t = text.slice(0, 24);
  switch (style) {
    case 'space': return `KY ${t};`;
    case 'ky2': return `KY2${t};`;
    case 'right': return `KY ${t.padStart(24)};`;
    default: return `KY ${t.padEnd(24)};`;
  }
}

/** Characters a Kenwood/Elecraft keyer sends. */
export const sanitizeKenwoodCw = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 /?.,=+\-@]/g, '').replace(/\s+/g, ' ');

/** S-meter number → S units label and 0..1. */
export function kenwoodS(m: KenwoodModel, raw: number): { sMeter: number; sLabel: string } {
  const db = raw <= m.s9 ? -54 + (54 * (raw - m.s0)) / Math.max(1, m.s9 - m.s0) : ((raw - m.s9) * m.sTopDb) / Math.max(1, m.sTop - m.s9);
  const s = Math.round((db + 54) / 6);
  return { sMeter: Math.max(0, Math.min(1, (db + 54) / (54 + m.sTopDb))), sLabel: db <= 0 ? `S${Math.max(0, Math.min(9, s))}` : `S9+${Math.round(db / 10) * 10}` };
}

export class Kenwood implements Radio {
  /** Polls in a row that failed (see pollfail.ts). */
  private pollFails = 0;
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  readonly m: KenwoodModel;
  private link: YaesuAsciiLink;
  private polling = false;
  private pollCount = 0;
  private holdPollUntil = 0;
  private cwAbort = false;
  /** The radio is in its data mode (DA1, DATA A…), or DATA-U was asked for on a radio without one. */
  private digi = false;
  private split = false;

  constructor(private transport: Transport, opts: { model?: KenwoodId; pollMs?: number } = {}) {
    this.m = KENWOOD_MODELS[opts.model ?? 'ts590'];
    this.pollMs = opts.pollMs ?? 250;
    this.caps = {
      modes: ['LSB', 'USB', 'CW', 'CW-R', 'AM', 'FM', 'DATA-U', 'DATA-L', 'RTTY'],
      maxPowerW: this.m.maxW, minPowerW: this.m.minW, hasTuner: !!this.m.tune, hasCwTextSend: true, bands: this.m.bands,
    };
    this.link = new YaesuAsciiLink(transport);
    this.link.timeoutMs = 700;
    this.link.onAnswer = (a) => this.parse(a);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }
  private pollMs: number;

  private get elecraft() { return this.m.maker === 'Elecraft'; }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private held = () => performance.now() < this.holdPollUntil;
  private hold(ms = 400) { this.holdPollUntil = performance.now() + ms; }
  /** The mode the radio reports, with its data flag folded in. */
  private uiMode(m: Mode): Mode {
    if (!this.digi) return m;
    return m === 'USB' ? 'DATA-U' : m === 'LSB' ? 'DATA-L' : m;
  }

  private parse(a: string) {
    const cmd = a.slice(0, 2), body = a.slice(2, -1);
    switch (cmd) {
      case 'IF': {
        const f = parseQmxIf(body);
        if (!f || this.held()) break;
        this.split = f.split;
        const patch: Partial<RadioState> = { freqHz: f.freqHz, tx: f.tx, vfo: f.vfo, split: f.split };
        if (this.m.data !== 'om') patch.mode = this.modeFrom(body[27]);
        this.update(patch);
        break;
      }
      case 'FA': if (this.state.vfo === 'A' && !this.held() && body) this.update({ freqHz: parseInt(body, 10) }); break;
      case 'FB': if (this.state.vfo === 'B' && !this.held() && body) this.update({ freqHz: parseInt(body, 10) }); break;
      case 'MD': if (!this.held() && /^[0-9A-F]/.test(body)) this.update({ mode: this.modeFrom(body[0]) }); break;
      case 'OM': // TS-990: OM0x is the MAIN band's mode (Elecraft's OM is its option list, read in connect)
        if (this.m.data === 'om' && !this.held() && body.length >= 2) {
          const m = CODE_TO_MODE[body[1]] ?? 'OTHER';
          this.digi = m === 'DATA-U' || m === 'DATA-L';
          this.update({ mode: m });
        }
        break;
      case 'DA': if (body) { this.digi = body === '1'; this.update({ mode: this.uiMode(this.baseMode(this.state.mode)) }); } break;
      case 'DT': if (body && this.elecraftDataMd) { this.update({ mode: this.elecraftData(body) }); } break;
      case 'TB': if (body) { this.split = body === '1'; this.update({ split: this.split }); } break;
      case 'TQ': if (body) this.update({ tx: body === '1' }); break;
      case 'KS': if (body) this.update({ keySpeedWpm: parseInt(body, 10) }); break;
      case 'PC': { const w = parseInt(body, 10); if (Number.isFinite(w)) this.update({ powerW: w }); break; }
      case 'SM': {
        // Kenwood "SM0nnnn" (TS-990 "SM0nnn"), Elecraft "SMnnnn".
        const raw = parseInt(this.elecraft ? body : body.slice(1), 10);
        if (Number.isFinite(raw)) this.update(kenwoodS(this.m, raw));
        break;
      }
      case 'RM': {
        // Kenwood meter: RM1 = SWR (0..30 on most; ~4 is 1.5, 8 is 2, 12 is 3), RM3 = power.
        if (body[0] === '1') {
          const n = parseInt(body.slice(1), 10);
          if (!Number.isFinite(n)) break;
          const swr = n <= 4 ? 1 + n / 8 : n <= 8 ? 1.5 + (n - 4) / 8 : n <= 12 ? 2 + (n - 8) / 4 : 3 + (n - 12) / 3;
          this.update({ swrMeter: Math.min(1, n / 30), swrLabel: n >= 30 ? '∞' : swr.toFixed(1) });
        } else if (body[0] === '3') {
          const n = parseInt(body.slice(1), 10);
          if (Number.isFinite(n)) this.update({ poMeter: Math.min(1, n / 30) });
        }
        break;
      }
    }
  }

  /** Elecraft: the last MD answer was DATA (6) or DATA-REV (9). */
  private elecraftDataMd: '6' | '9' | '' = '';
  private elecraftData(dt: string): Mode {
    if (dt === '1' || dt === '2') return this.elecraftDataMd === '9' ? 'RTTY-R' : 'RTTY';
    return this.elecraftDataMd === '9' ? 'DATA-L' : 'DATA-U';
  }
  private baseMode(m: Mode): Mode { return m === 'DATA-U' ? 'USB' : m === 'DATA-L' ? 'LSB' : m; }
  private modeFrom(code: string): Mode {
    if (this.elecraft) {
      if (code === '6' || code === '9') {
        const was = this.elecraftDataMd;
        this.elecraftDataMd = code;
        this.digi = true;
        // Keep what DT said while the radio stays in DATA; ask again when it changes.
        if (was !== code) void this.link.query('DT;').catch(() => { /* ignore */ });
        return this.state.mode.startsWith('DATA') || this.state.mode.startsWith('RTTY') ? this.state.mode : code === '9' ? 'DATA-L' : 'DATA-U';
      }
      this.elecraftDataMd = '';
      this.digi = false;
      return CODE_TO_MODE[code] ?? 'OTHER';
    }
    const m = CODE_TO_MODE[code] ?? 'OTHER';
    if (m !== 'USB' && m !== 'LSB') this.digi = false;
    return this.uiMode(m);
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    await this.link.send(';');
    let id = '';
    for (let i = 0; i < 3 && !id; i++) { try { id = (await this.link.query('ID;')).slice(2, -1); } catch { /* retry */ } }
    if (!id) {
      await this.transport.close();
      throw new Error(`No reply from the ${this.m.label}. Check it's on, the serial port and the baud (the radio's menu and Settings → Radio must match).`);
    }
    let label = this.m.label;
    if (!this.m.ids.includes(id)) {
      this.onLog?.('info', `The radio answered ID ${id}, not ${this.m.ids.join('/')}: check the radio picked in Settings → Radio. Carrying on with the ${this.m.label}'s commands.`);
    } else if (this.m.id === 'ts590') label = id === '023' ? 'Kenwood TS-590SG' : 'Kenwood TS-590S';
    if (this.elecraft) {
      try {
        const om = await this.link.query('OM;');
        if (this.m.id === 'k3') label = /R/.test(om.slice(2)) ? 'Elecraft K3S' : 'Elecraft K3';
      } catch { /* older firmware */ }
    }
    this.update({ model: label });
    await this.link.send('AI0;');
    const first = ['IF;', 'PC;', 'KS;'];
    if (this.m.data === 'da') first.push('DA;');
    if (this.m.data === 'om') first.push('OM0;', 'FA;', 'TB;');
    for (const q of first) { try { await this.link.query(q, q.slice(0, 2)); } catch (e) { this.onLog?.('err', `${q} ${(e as Error).message}`); } }
    this.update({ connected: true });
    this.polling = true;
    void this.pollLoop();
  }

  private async pollLoop() {
    while (this.polling) {
      const t0 = performance.now();
      if (!this.held()) {
        try {
          this.pollCount++;
          if (this.m.data === 'om') {
            // TS-990: the MAIN band's frequency and mode; transmit is what DitDahDeck set.
            await this.link.query('FA;');
            if (this.pollCount % 2 === 0) await this.link.query('OM0;', 'OM');
            if (this.pollCount % 10 === 0) await this.link.query('TB;');
          } else {
            await this.link.query('IF;');
            if (this.m.data === 'da' && this.pollCount % 4 === 0 && !this.state.tx) await this.link.query('DA;');
          }
          if (this.state.tx) {
            if (!this.elecraft) { await this.link.query('RM;').catch(() => { /* no meter answer */ }); }
          } else await this.link.query(this.elecraft ? 'SM;' : 'SM0;', 'SM');
          if (this.pollCount % 25 === 0 && !this.state.tx) { await this.link.query('PC;'); await this.link.query('KS;'); }
        this.pollFails = 0;
        } catch (e) { if (this.polling) this.onLog?.(pollFailLevel(++this.pollFails), (e as Error).message); }
      }
      await new Promise((r) => setTimeout(r, Math.max(20, this.pollMs - (performance.now() - t0))));
    }
  }

  async disconnect(): Promise<void> {
    this.polling = false; this.cwAbort = true;
    try { if (this.state.tx) await this.link.send('RX;'); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number): Promise<void> {
    hz = Math.round(Math.max(30_000, Math.min(60_000_000, hz)));
    this.hold(); this.update({ freqHz: hz });
    await this.link.send(`${this.state.vfo === 'B' ? 'FB' : 'FA'}${String(hz).padStart(11, '0')};`, true);
  }

  async setMode(m: Mode): Promise<void> {
    if (m === 'OTHER') return;
    this.hold(600);
    const data = m === 'DATA-U' || m === 'DATA-L';
    this.update({ mode: m });
    switch (this.m.data) {
      case 'dt': { // Elecraft: DATA (MD6) or DATA-REV (MD9) with sub-mode DATA A (DT0) or AFSK A (DT1)
        if (data || m === 'RTTY' || m === 'RTTY-R') {
          const rev = m === 'DATA-L' || m === 'RTTY-R';
          this.elecraftDataMd = rev ? '9' : '6';
          this.digi = true;
          await this.link.send(`MD${rev ? 9 : 6};`, true);
          await this.link.send(`DT${data ? 0 : 1};`, true);
        } else {
          this.elecraftDataMd = ''; this.digi = false;
          await this.link.send(`MD${MODE_TO_CODE[m]};`, true);
        }
        return;
      }
      case 'om': { // TS-990: one letter for each mode, the data modes included
        const code = m === 'DATA-U' ? 'D' : m === 'DATA-L' ? 'C' : MODE_TO_CODE[m];
        this.digi = data;
        await this.link.send(`OM0${code};`, true);
        return;
      }
      case 'da': // TS-590/890: the mode, then the data flag
        this.digi = data;
        await this.link.send(`MD${MODE_TO_CODE[this.baseMode(m)]};`, true);
        if (data || m === 'USB' || m === 'LSB') await this.link.send(`DA${data ? 1 : 0};`, true);
        return;
      default: // TS-480: no data mode
        this.digi = data;
        await this.link.send(`MD${MODE_TO_CODE[this.baseMode(m)]};`, true);
    }
  }

  async setPtt(on: boolean): Promise<void> {
    if (!on) this.cwAbort = true;
    await this.link.send(on ? (this.m.txData && this.digi ? 'TX1;' : 'TX;') : 'RX;', true);
    this.update(on ? { tx: true } : { tx: false, poMeter: null, swrMeter: null, swrLabel: '' });
  }

  async readPower(): Promise<void> { if (!this.state.tx) await this.link.query('PC;'); }

  async setPower(w: number): Promise<void> {
    w = Math.round(Math.max(this.m.minW, Math.min(this.m.maxW, w)));
    this.update({ powerW: w });
    await this.link.send(`PC${String(w).padStart(3, '0')};`);
  }

  async selectVfo(v: 'A' | 'B'): Promise<void> {
    if (this.elecraft || this.m.data === 'om') {
      // The Elecrafts receive on VFO A (B is for split), and the TS-990's VFOs belong to its MAIN/SUB bands.
      if (v === 'B') this.onLog?.('info', `The ${this.m.label} receives on VFO A here: use Swap A/B, or Split to transmit on B.`);
      this.update({ vfo: 'A' });
      return;
    }
    await this.link.send(`FR${v === 'B' ? 1 : 0};`);
    await this.link.send(`FT${v === 'B' ? 1 : 0};`);
    this.update({ vfo: v });
    try { await this.link.query(v === 'B' ? 'FB;' : 'FA;'); } catch { /* ignore */ }
  }

  async swapVfo(): Promise<void> {
    const a = await this.link.query('FA;'), b = await this.link.query('FB;');
    await this.link.send(`FA${b.slice(2, -1)};`);
    await this.link.send(`FB${a.slice(2, -1)};`);
    this.hold(0);
  }

  async tune(): Promise<void> {
    if (!this.m.tune) throw new Error(`The ${this.m.label} has no tuner DitDahDeck can start`);
    await this.link.send(this.m.tune);
    this.hold(800);
  }

  async setKeySpeed(wpm: number): Promise<void> {
    wpm = Math.round(Math.max(this.elecraft ? 8 : 4, Math.min(this.elecraft ? 50 : 60, wpm)));
    this.update({ keySpeedWpm: wpm });
    await this.link.send(`KS${String(wpm).padStart(3, '0')};`);
  }

  /** Keyboard CW through the radio's keyer buffer, 24 characters at a time, waiting while "KY;" says it's full. */
  async sendCw(text: string): Promise<void> {
    const clean = sanitizeKenwoodCw(text).trim();
    if (!clean) return;
    if (!this.state.mode.startsWith('CW')) throw new Error(`Put the ${this.m.label} in CW mode to send CW`);
    this.cwAbort = false;
    const chunks: string[] = [];
    for (let rest = clean; rest.length;) {
      let cut = rest.length <= 24 ? rest.length : rest.lastIndexOf(' ', 24);
      if (cut <= 0) cut = 24;
      chunks.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    for (const c of chunks) {
      for (let tries = 0; tries < 400 && !this.cwAbort; tries++) {
        let st = '';
        try { st = await this.link.query('KY;'); } catch { break; }
        if (st !== 'KY1;') break;
        await new Promise((r) => setTimeout(r, 150));
      }
      if (this.cwAbort) return;
      await this.link.send(kyCommand(this.m.ky, c));
    }
    await new Promise((r) => setTimeout(r, Math.min(4000, cwDurationMs(chunks[chunks.length - 1], this.state.keySpeedWpm ?? 20) * 0.2)));
  }
  stopCw() { this.cwAbort = true; }

  // ---- rig panel ----
  private ctl: Record<string, number> = {};
  controls(): RigControl[] {
    const c: RigControl[] = [{ id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' }];
    if (this.m.tune) c.push({ id: 'tune', label: 'Tune', kind: 'button', group: 'Transmit', hint: this.elecraft ? 'Taps the ATU button' : 'Starts the antenna tuner' });
    return c;
  }
  async readControls(): Promise<Record<string, number>> {
    this.ctl.split = this.split ? 1 : 0;
    return { ...this.ctl };
  }
  async setControl(id: string, v: number): Promise<void> {
    if (id === 'split') {
      if (this.m.data === 'om') await this.link.send(`TB${v ? 1 : 0};`);
      else if (this.elecraft) await this.link.send(`FT${v ? 1 : 0};`);
      else { await this.link.send('FR0;'); await this.link.send(`FT${v ? 1 : 0};`); }
      this.split = !!v;
      this.update({ split: this.split });
    } else if (id === 'tune') await this.tune();
    else throw new Error(`Unknown control ${id}`);
    this.ctl[id] = v;
  }
}
