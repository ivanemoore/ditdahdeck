// DL2MAN / PE1NNZ (tr)uSDX driver.
// The (tr)uSDX's USB port is a serial port (CH340) speaking a small subset of the Kenwood TS-480 CAT set, at
// 115200 bps (38400 on firmware before 2.00t), 8N1, no flow control. DTR must be high; RTS high keys the
// transmitter, so it's kept low.
//  - Frequency FA (11 digits), mode MD (1 LSB, 2 USB, 3 CW, 4 FM, 5 AM), status IF (TS-480 layout),
//    transmit TX; / RX;. Little else: no power, S-meter, keyer text or tuner commands, so those aren't offered.
//  - It has no USB sound card. Audio goes through its jacks (an audio cable or interface to the computer); the
//    firmware's own audio stream over the serial link (UA1) isn't used here.
import { pollFailLevel } from './pollfail';
import { parseQmxIf } from './qmx';
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState, type Transport } from './types';
import { YaesuAsciiLink } from './yaesu-ascii';

const MODE_TO_CODE: Partial<Record<Mode, string>> = { LSB: '1', USB: '2', CW: '3', FM: '4', AM: '5', 'DATA-U': '2', 'DATA-L': '1' };
const CODE_TO_MODE: Record<string, Mode> = { '1': 'LSB', '2': 'USB', '3': 'CW', '4': 'FM', '5': 'AM' };

/** Bands the (tr)uSDX covers: 80 to 10 m (its five low-pass filters). */
export const TRUSDX_BANDS = ['80', '60', '40', '30', '20', '17', '15', '12', '10'];

export class TrUsdx implements Radio {
  /** Polls in a row that failed (see pollfail.ts). */
  private pollFails = 0;
  readonly caps: RadioCapabilities = { modes: ['LSB', 'USB', 'CW', 'AM', 'FM', 'DATA-U'], maxPowerW: 5, minPowerW: 0, hasTuner: false, hasCwTextSend: false, bands: TRUSDX_BANDS };
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;
  private link: YaesuAsciiLink;
  private polling = false;
  private holdPollUntil = 0;
  private digi = false; // DATA-U requested: the (tr)uSDX is simply in USB

  constructor(private transport: Transport, private opts: { pollMs?: number } = {}) {
    this.link = new YaesuAsciiLink(transport);
    this.link.timeoutMs = 700;
    this.link.onAnswer = (a) => this.parse(a);
    this.link.onLog = (d, t) => this.onLog?.(d, t);
    transport.onClose = () => { this.polling = false; this.update({ connected: false }); this.onLog?.('err', 'Radio disconnected'); };
  }

  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }
  private held = () => performance.now() < this.holdPollUntil;
  private hold(ms = 400) { this.holdPollUntil = performance.now() + ms; }
  private uiMode(m: Mode): Mode { return m === 'USB' && this.digi ? 'DATA-U' : m; }

  private parse(a: string) {
    const cmd = a.slice(0, 2), body = a.slice(2, -1);
    switch (cmd) {
      case 'IF': {
        const f = parseQmxIf(body);
        if (!f || this.held()) break;
        const m = CODE_TO_MODE[body[27]] ?? f.mode;
        if (m !== 'USB') this.digi = false;
        this.update({ freqHz: f.freqHz, tx: f.tx, mode: this.uiMode(m), vfo: 'A' });
        break;
      }
      case 'FA': if (!this.held() && body) this.update({ freqHz: parseInt(body, 10) }); break;
      case 'MD': if (!this.held() && body) { const m = CODE_TO_MODE[body[0]] ?? 'OTHER'; if (m !== 'USB') this.digi = false; this.update({ mode: this.uiMode(m) }); } break;
    }
  }

  async connect(): Promise<void> {
    await this.transport.open();
    this.onLog?.('info', `Opened ${this.transport.label}`);
    await this.link.send(';');
    let ok = '';
    for (let i = 0; i < 3 && !ok; i++) {
      try { ok = await this.link.query('ID;'); } catch { try { ok = await this.link.query('FA;'); } catch { /* retry */ } }
    }
    if (!ok) {
      await this.transport.close();
      throw new Error('No reply from the (tr)uSDX. Check it\'s on, pick its USB serial port, and set the CAT speed to 115200 (38400 for firmware before 2.00t).');
    }
    this.update({ model: '(tr)uSDX' });
    try { await this.link.query('IF;'); } catch (e) { this.onLog?.('err', (e as Error).message); }
    this.update({ connected: true, powerW: 5 });
    this.polling = true;
    void this.pollLoop();
  }

  private async pollLoop() {
    while (this.polling) {
      const t0 = performance.now();
      if (!this.held()) {
        try { await this.link.query('IF;'); this.pollFails = 0; } catch (e) { if (this.polling) this.onLog?.(pollFailLevel(++this.pollFails), (e as Error).message); }
      }
      await new Promise((r) => setTimeout(r, Math.max(20, (this.opts.pollMs ?? 300) - (performance.now() - t0))));
    }
  }

  async disconnect(): Promise<void> {
    this.polling = false;
    try { if (this.state.tx) await this.link.send('RX;'); } catch { /* ignore */ }
    await this.transport.close();
    this.update({ connected: false, tx: false });
  }

  async setFrequency(hz: number): Promise<void> {
    hz = Math.round(Math.max(100_000, Math.min(30_000_000, hz)));
    this.hold(); this.update({ freqHz: hz });
    await this.link.send(`FA${String(hz).padStart(11, '0')};`, true);
  }

  async setMode(m: Mode): Promise<void> {
    const code = MODE_TO_CODE[m];
    if (!code) throw new Error(`Mode ${m} isn't available on the (tr)uSDX`);
    this.hold();
    this.digi = m === 'DATA-U';
    this.update({ mode: m });
    await this.link.send(`MD${code};`, true);
  }

  async setPtt(on: boolean): Promise<void> {
    await this.link.send(on ? 'TX;' : 'RX;', true);
    this.update({ tx: on });
  }

  async setPower(_w: number): Promise<void> {
    // About 5 W, set by the supply voltage and the radio's own menu: there's no CAT command for it.
    this.onLog?.('info', '(tr)uSDX output power is set by its supply voltage and menu, not over CAT.');
  }

  async selectVfo(v: 'A' | 'B'): Promise<void> {
    if (v === 'B') this.onLog?.('info', 'The (tr)uSDX\'s VFO B isn\'t reachable over CAT.');
  }
  async swapVfo(): Promise<void> { this.onLog?.('info', 'The (tr)uSDX\'s VFOs can\'t be swapped over CAT.'); }
  async tune(): Promise<void> { throw new Error('The (tr)uSDX has no tuner to start over CAT'); }
  async setKeySpeed(wpm: number): Promise<void> { this.update({ keySpeedWpm: Math.round(wpm) }); }
  async sendCw(_text: string): Promise<void> {
    throw new Error('The (tr)uSDX can\'t send CW text over CAT. Use a keying line or Audio tone (no cable) in Settings → Radio → CW sending.');
  }
  stopCw() { /* nothing queued in the radio */ }
}
