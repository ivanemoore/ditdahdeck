// A radio DitDahDeck can't control (no CAT): handhelds, older rigs, kits. Its bands, modes and power are set in
// Settings, so the spot filters, band menus and log fit it. "Connecting" just starts using it; the frequency and
// mode are what you set here (a spot click, the band menu, the arrows, or double-click the frequency to type it),
// and you set the radio to match. Nothing is sent anywhere.
import { BANDS } from '../bands';
import { emptyState, type Mode, type Radio, type RadioCapabilities, type RadioState } from './types';

export interface ManualRigSettings {
  name: string;
  /** Band names from bands.ts ('40', '2', '70c'…). */
  bands: string[];
  modes: Mode[];
  maxW: number;
  /** Where it was last set, to start there next time. */
  freqHz?: number;
  mode?: Mode;
}
export const defaultManualRig = (): ManualRigSettings => ({ name: 'My radio', bands: ['2', '70c'], modes: ['FM'], maxW: 5 });

export class ManualRadio implements Radio {
  readonly caps: RadioCapabilities;
  state: RadioState = emptyState();
  onState: ((s: RadioState) => void) | null = null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null = null;

  constructor(private cfg: ManualRigSettings, private remember: (hz: number, mode: Mode) => void = () => undefined) {
    const modes = cfg.modes.length ? cfg.modes : ['USB' as Mode];
    this.caps = { modes, maxPowerW: Math.max(1, cfg.maxW || 5), minPowerW: 0, hasTuner: false, hasCwTextSend: false, bands: cfg.bands.length ? cfg.bands : undefined };
  }
  private update(p: Partial<RadioState>) { Object.assign(this.state, p); this.onState?.({ ...this.state }); }

  async connect(): Promise<void> {
    const mode = this.cfg.mode && this.caps.modes.includes(this.cfg.mode) ? this.cfg.mode : this.caps.modes[0];
    // First time: the usual frequency on its first band (146.520 on 2 m).
    const first = BANDS.find((b) => this.cfg.bands.includes(b.name));
    this.update({ connected: true, model: this.cfg.name || 'Radio (no CAT)', freqHz: this.cfg.freqHz || first?.start || 0, mode, powerW: this.caps.maxPowerW });
    this.onLog?.('info', `${this.cfg.name || 'This radio'} has no CAT: set the radio to match DitDahDeck's frequency and mode.`);
  }
  async disconnect(): Promise<void> { this.update({ connected: false, tx: false }); }
  async setFrequency(hz: number): Promise<void> { this.update({ freqHz: Math.round(hz) }); this.remember(this.state.freqHz, this.state.mode); }
  async setMode(m: Mode): Promise<void> { this.update({ mode: m }); this.remember(this.state.freqHz, m); }
  async setPtt(_on: boolean): Promise<void> { throw new Error(`${this.cfg.name || 'This radio'} has no CAT: key it yourself (PTT or VOX).`); }
  async setPower(w: number): Promise<void> { this.update({ powerW: w }); }
  async selectVfo(v: 'A' | 'B'): Promise<void> { this.update({ vfo: v }); }
  async swapVfo(): Promise<void> { /* nothing to swap */ }
  async tune(): Promise<void> { throw new Error('No tuner to start on a radio without CAT'); }
}
