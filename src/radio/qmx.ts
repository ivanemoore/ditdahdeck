// QRP Labs QMX / QMX+ driver.
// The QMX's USB port shows up as a serial (CAT) port plus a USB sound card. Its CAT is Kenwood TS-480 style
// ("FA00014074000;", ';' terminated, "?;" on error) as described in QRP Labs' QMX CAT manual.
//  - Frequency: FA/FB with 11 digits. Mode: MD1 LSB, 2 USB, 3 CW, 6 FSK, 7 CW-R, 9 FSK-R (MD8 = SWR tune).
//  - IF; status: freq(11) + 5 spaces + RIT(5) + RIT on + XIT + bank + ch(2) + TX + mode + RX VFO + scan + split + tone + tone# + ' '
//  - KY "KY text;" queues CW text in an 80-character circular buffer; "KY;" answers 0 (sending, room), 1 (nearly full), 2 (idle).
//  - TQ0/TQ1 RX/TX, KS keyer speed, PC power (tenths of a watt, read only), SW SWR (hundredths, read only).
//  - SS0 selects USB audio from the computer as the SSB/digital source.
import { pollFailLevel } from './pollfail';
import { cwDurationMs } from './ft710';
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type RigControl, type Transport } from './types';
import { YaesuAsciiLink } from './yaesu-ascii';

const MODE_TO_CODE: Partial<Record<Mode, string>> = { LSB: '1', USB: '2', CW: '3', 'CW-R': '7', AM: '5', RTTY: '6', 'RTTY-R': '9', 'DATA-U': '2', 'DATA-L': '1' };
const CODE_TO_MODE: Record<string, Mode> = { '1': 'LSB', '2': 'USB', '3': 'CW', '5': 'AM', '6': 'RTTY', '7': 'CW-R', '9': 'RTTY-R' };

/** Characters the QMX keyer sends; its prosign shortcuts ([ BT, _ AR, < AS, > SK, = KN) are kept. */
export const sanitizeQmxCw = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 /?.,=+\-[\]_<>#\\%]/g, '').replace(/\s+/g, ' ');

/** Parse the QMX "IF" body (without "IF" and ';'). */
export function parseQmxIf(body: string): { freqHz: number; tx: boolean; mode: Mode; vfo: 'A' | 'B'; split: boolean } | null {
  if (body.length < 33) return null;
  const freqHz = parseInt(body.slice(0, 11), 10);
  if (!Number.isFinite(freqHz)) return null;
  return {
    freqHz,
    tx: body[26] === '1',
    mode: CODE_TO_MODE[body[27]] ?? 'OTHER',
    vfo: body[28] === '1' ? 'B' : 'A',
    split: body[30] === '1',
  };
}

export class Qmx implements Radio {
  /** Polls in a row that failed (see pollfail.ts). */
  private pollFails = 0;
  readonly caps: RadioCapabilities = { modes: ['LSB', 'USB', 'CW', 'CW-R', 'DATA-U', 'RTTY'], maxPowerW: 5, minPowerW: 0, hasTuner: false, hasCwTextSend: true };
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private link: YaesuAsciiLink;
  private polling = false;
  private pollCount = 0;
  private holdPollUntil = 0;
  private cwAbort = false;
  private digi = false; // DATA-U requested (QMX uses USB mode with USB audio)
  private split = false;
  version = '';

  constructor(private transport: Transport, private opts: { pollMs?: number } = {}) {
    this.link = new YaesuAsciiLink(transport);
    this.link.timeoutMs = 700;
    this.link.onAnswer = (a) => this.parse(a);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }

  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private held = () => performance.now() < this.holdPollUntil;
  private hold(ms = 300) { this.holdPollUntil = performance.now() + ms; }
  private uiMode(m: Mode): Mode { return m === 'USB' && this.digi ? 'DATA-U' : m; }

  private parse(a: string) {
    const cmd = a.slice(0, 2), body = a.slice(2, -1);
    switch (cmd) {
      case 'IF': {
        const f = parseQmxIf(body);
        if (!f || this.held()) break;
        this.split = f.split;
        if (this.state.split !== f.split) this.update({ split: f.split });
        if (f.mode !== 'USB') this.digi = false;
        this.update({ freqHz: f.freqHz, tx: f.tx, mode: this.uiMode(f.mode), vfo: f.vfo });
        break;
      }
      case 'FA': if (this.state.vfo === 'A' && !this.held() && body) this.update({ freqHz: parseInt(body, 10) }); break;
      case 'FB': if (this.state.vfo === 'B' && !this.held() && body) this.update({ freqHz: parseInt(body, 10) }); break;
      case 'MD': if (!this.held() && body) { const m = CODE_TO_MODE[body[0]] ?? 'OTHER'; if (m !== 'USB') this.digi = false; this.update({ mode: this.uiMode(m) }); } break;
      case 'TQ': if (body) this.update({ tx: body === '1' }); break;
      case 'KS': if (body) this.update({ keySpeedWpm: parseInt(body, 10) }); break;
      case 'PC': if (body) { const w = parseInt(body, 10) / 10; if (Number.isFinite(w)) this.update(this.state.tx ? { poMeter: Math.min(1, w / 6), poWatts: w, powerW: this.state.powerW ?? w } : { powerW: w }); } break;
      case 'SW': {
        if (!body) break;
        const swr = parseInt(body, 10) / 100;
        if (Number.isFinite(swr)) this.update({ swrMeter: Math.min(1, (swr - 1) / 4), swrLabel: swr >= 9.9 ? '∞' : swr.toFixed(1) });
        break;
      }
      case 'SM': {
        // dB value; roughly 6 dB per S unit with S9 ≈ 54 dB on this scale.
        const db = parseInt(body.replace(/^0(?=\d{4})/, ''), 10);
        if (!Number.isFinite(db)) break;
        const s = db / 6;
        this.update({ sMeter: Math.max(0, Math.min(1, db / 114)), sLabel: s <= 9 ? `S${Math.max(0, Math.round(s))}` : `S9+${Math.round((db - 54) / 5) * 5}` });
        break;
      }
      case 'VN': this.version = body; break;
    }
  }

  /** Menu path (by index) of a display-only item that shows the supply voltage, if the firmware has one. */
  private vPath: string | null = null;
  /** The QMX CAT manual has no voltage command, but its menu can be browsed over CAT (MM…?;). Look, read-only,
   *  for a display-only item named like a supply/battery voltage, at the top level and one sub-menu down. */
  private async findVoltage() {
    const look = async (path: string, depth: number): Promise<void> => {
      for (let i = 0; i < 24 && this.polling && !this.vPath; i++) {
        let r: string;
        try { r = await this.link.query(`MM${path}${i}?;`, 'MM'); } catch { return; }
        const [type, , name = ''] = r.slice(2, -1).split('|');
        if (type === '6' && /volt|supply|batt|vcc|\bvin\b/i.test(name)) { this.vPath = `${path}${i}`; return; }
        if (type === '0' && depth < 1 && /diag|system|info|status|power|batt/i.test(name)) await look(`${path}${i}|`, depth + 1);
      }
    };
    await look('', 0);
    if (this.vPath) { this.onLog?.('info', 'QMX: reading the supply voltage from its menu'); await this.readVoltage(); }
  }
  private async readVoltage() {
    if (!this.vPath) return;
    try {
      const r = await this.link.query(`MM${this.vPath};`, 'MM');
      const v = parseFloat(/(\d+(?:\.\d+)?)/.exec(r.slice(2))?.[1] ?? '');
      if (v >= 3 && v <= 20) this.update({ supplyV: Math.round(v * 10) / 10 });
    } catch { /* not this time */ }
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    await this.link.send(';');
    let om = '';
    for (let i = 0; i < 3 && !om; i++) { try { om = await this.link.query('OM;'); } catch { try { om = await this.link.query('ID;'); } catch { /* retry */ } } }
    if (!om) { await this.transport.close(); throw new Error('No reply from the QMX. Pick its USB serial port (not the audio device) and check the radio is on.'); }
    try { await this.link.query('VN;'); } catch { /* old firmware */ }
    this.update({ model: om.startsWith('OMQ') || om.startsWith('ID020') ? (om.includes('P') ? 'QMX+' : 'QMX') + (this.version ? ` ${this.version.replace(/QMX\+?$/, '').replace(/_/g, '.')}` : '') : 'Kenwood-compatible' });
    await this.link.send('AI0;');
    for (const q of ['IF;', 'KS;', 'PC;']) { try { await this.link.query(q); } catch (e) { this.onLog?.('err', (e as Error).message); } }
    this.update({ connected: true });
    this.polling = true;
    void this.pollLoop();
    void this.findVoltage();
  }

  private async pollLoop() {
    while (this.polling) {
      const t0 = performance.now();
      if (!this.held()) {
        try {
          this.pollCount++;
          await this.link.query('IF;');
          if (this.state.tx) { await this.link.query('SW;'); await this.link.query('PC;'); }
          else await this.link.query('SM0;', 'SM');
          if (this.pollCount % 25 === 0) { await this.link.query('KS;'); await this.link.query('PC;'); }
          if (this.vPath && !this.state.tx && this.pollCount % 40 === 20) await this.readVoltage();
        this.pollFails = 0;
        } catch (e) { if (this.polling) this.onLog?.(pollFailLevel(++this.pollFails), (e as Error).message); }
      }
      await new Promise((r) => setTimeout(r, Math.max(20, (this.opts.pollMs ?? 250) - (performance.now() - t0))));
    }
  }

  async disconnect(): Promise<void> {
    this.polling = false; this.cwAbort = true;
    try { if (this.state.tx) await this.link.send('TQ0;'); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number): Promise<void> {
    hz = Math.round(Math.max(100_000, Math.min(60_000_000, hz)));
    this.hold(); this.update({ freqHz: hz });
    await this.link.send(`${this.state.vfo === 'B' ? 'FB' : 'FA'}${String(hz).padStart(11, '0')};`, true);
  }

  async setMode(m: Mode): Promise<void> {
    const code = MODE_TO_CODE[m];
    if (!code) throw new Error(`Mode ${m} isn't available on the QMX`);
    this.hold();
    this.digi = m === 'DATA-U';
    this.update({ mode: m });
    await this.link.send(`MD${code};`, true);
    if (m === 'DATA-U' || m === 'USB' || m === 'LSB') { try { await this.link.send(m === 'DATA-U' ? 'SS0;' : 'SS2;', true); } catch { /* CW-only firmware */ } }
  }

  async setPtt(on: boolean): Promise<void> {
    if (!on) this.cwAbort = true;
    await this.link.send(on ? 'TQ1;' : 'TQ0;', true);
    this.update({ tx: on });
  }

  async readPower(): Promise<void> { if (!this.state.tx) await this.link.query('PC;'); }

  async setPower(_w: number): Promise<void> {
    // The QMX's output depends on its supply voltage and its band calibration; there's no CAT power setting.
    this.onLog?.('info', 'QMX output power is set by the supply voltage and the radio\'s menu, not over CAT.');
  }

  async selectVfo(v: 'A' | 'B'): Promise<void> {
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
    await this.link.query('IF;');
  }

  /** "Tune": the QMX's SWR mode (MD8) sends a carrier and measures SWR; DitDahDeck runs it for 3 s then restores the mode. */
  async tune(): Promise<void> {
    const back = this.state.mode;
    await this.link.send('MD8;');
    await new Promise((r) => setTimeout(r, 3000));
    try { await this.link.query('SW;'); } catch { /* ignore */ }
    await this.setMode(back === 'OTHER' ? 'CW' : back);
  }

  async setKeySpeed(wpm: number): Promise<void> {
    wpm = Math.round(Math.max(5, Math.min(50, wpm)));
    this.update({ keySpeedWpm: wpm });
    await this.link.send(`KS${String(wpm).padStart(3, '0')};`);
  }

  /** Keyboard CW through the QMX's 80-character buffer: send up to ~60 characters at a time, waiting for room. */
  async sendCw(text: string): Promise<void> {
    const clean = sanitizeQmxCw(text).trim();
    if (!clean) return;
    if (!this.state.mode.startsWith('CW')) throw new Error('Put the QMX in CW mode to send CW');
    this.cwAbort = false;
    const wpm = this.state.keySpeedWpm ?? 20;
    const chunks: string[] = [];
    let rest = clean;
    while (rest.length) {
      let cut = rest.length <= 60 ? rest.length : rest.lastIndexOf(' ', 60);
      if (cut <= 0) cut = 60;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    for (let i = 0; i < chunks.length && !this.cwAbort; i++) {
      // Wait until the buffer has room (0 = sending with room, 2 = idle).
      for (let tries = 0; tries < 400 && !this.cwAbort; tries++) {
        let st = '';
        try { st = await this.link.query('KY;'); } catch { break; }
        if (st === 'KY2;' || (st === 'KY0;' && i > 0 && chunks[i].length <= 20)) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      if (this.cwAbort) break;
      await this.link.send(`KY ${chunks[i]}${i < chunks.length - 1 ? ' ' : ''};`);
      if (i === chunks.length - 1) await new Promise((r) => setTimeout(r, Math.min(4000, cwDurationMs(chunks[i], wpm) * 0.2)));
    }
  }
  stopCw() { this.cwAbort = true; }

  // ---- rig panel: what the QMX exposes over CAT ----
  private ctl: Record<string, number> = {};
  controls(): RigControl[] {
    return [
      { id: 'split', label: 'Split', kind: 'toggle', group: 'Transmit' },
      { id: 'ss', label: 'SSB/digi audio', kind: 'select', group: 'Transmit', options: [{ v: 0, label: 'USB audio (PC)' }, { v: 2, label: 'Mic' }, { v: 1, label: 'Two-tone test' }], hint: 'QMX+ SSB firmware' },
    ];
  }
  async readControls(): Promise<Record<string, number>> {
    try { this.ctl.split = parseInt((await this.link.query('SP;')).slice(2, -1), 10) || 0; } catch { this.ctl.split = this.split ? 1 : 0; }
    try { this.ctl.ss = parseInt((await this.link.query('SS;')).slice(2, -1), 10) || 0; } catch { /* CW firmware */ }
    return { ...this.ctl };
  }
  async setControl(id: string, v: number): Promise<void> {
    if (id === 'split') { await this.link.send(`SP${v ? 1 : 0};`); this.update({ split: !!v }); }
    else if (id === 'ss') await this.link.send(`SS${v};`);
    else throw new Error(`Unknown control ${id}`);
    this.ctl[id] = v;
  }
}
