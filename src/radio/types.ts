// Common radio abstraction shared by every driver (Yaesu, Icom, Xiegu, QMX, (tr)uSDX, rigctld, FLRig, manual).

export type Mode =
  | 'LSB' | 'USB' | 'CW' | 'CW-R' | 'AM' | 'FM'
  | 'DATA-L' | 'DATA-U' | 'RTTY' | 'RTTY-R' | 'OTHER';

export interface RadioState {
  connected: boolean;
  model: string;
  freqHz: number;
  mode: Mode;
  vfo: 'A' | 'B';
  tx: boolean;
  powerW: number | null;      // power setting
  sMeter: number | null;      // 0..1 normalised
  sLabel: string;             // e.g. "S7", "S9+20"
  poMeter: number | null;     // 0..1 normalised (TX)
  poWatts?: number | null;    // measured output in watts, when the radio reports it
  poRaw?: number | null;      // the radio's own power-meter number (FT-710 RM5: 0–255), for checking the calibration
  supplyV?: number | null;    // supply (battery) voltage, when the radio reports it
  /** Split (transmit on the other VFO). G90: what DitDahDeck last set, since it can't report it. */
  split?: boolean;
  swrMeter: number | null;    // 0..1 normalised (TX)
  swrLabel: string;
  keySpeedWpm: number | null;
  /** CW pitch (sidetone / receive offset) in Hz, when the radio reports it. */
  cwPitchHz?: number;
  /** What to do on the radio before it can work, shown in a bar under the rig bar (UV-K5: open its FT8 screen). */
  guide?: string;
}

/** Drop keys whose value is undefined, so `{ ...defaults, ...defined(opts) }` keeps the defaults for them. */
export function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export const emptyState = (): RadioState => ({
  connected: false, model: '—', freqHz: 0, mode: 'USB', vfo: 'A', tx: false,
  powerW: null, sMeter: null, sLabel: '', poMeter: null, swrMeter: null,
  swrLabel: '', keySpeedWpm: null,
});

export interface RadioCapabilities {
  modes: Mode[];
  /** What the radio itself calls a mode, when it differs (G90: U-D / L-D for the data modes). */
  modeLabels?: Partial<Record<Mode, string>>;
  maxPowerW: number;
  minPowerW: number;
  hasTuner: boolean;
  /** Bands the radio transmits on (names as in bands.ts); all bands when not given. */
  bands?: string[];
  hasCwTextSend: boolean;
}

/** Byte-level link to a radio (Web Serial, WebUSB, Bluetooth, simulator). */
export interface Transport {
  open(): Promise<void>;
  close(): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  onData: ((chunk: Uint8Array) => void) | null;
  onClose: (() => void) | null;
  readonly label: string;
}

/** A receiver/transmitter setting shown in the rig panel (filters, noise blanker, AGC, split, RIT…). */
export interface RigControl {
  id: string;
  label: string;
  kind: 'toggle' | 'select' | 'range' | 'button';
  group: 'CW' | 'Receive' | 'Filter' | 'Noise' | 'Transmit';
  options?: { v: number; label: string }[];
  min?: number; max?: number; step?: number; unit?: string;
  hint?: string;
}

export interface Radio {
  readonly caps: RadioCapabilities;
  readonly state: RadioState;
  onState: ((s: RadioState) => void) | null;
  onLog: ((dir: 'tx' | 'rx' | 'info' | 'err', text: string) => void) | null;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  setFrequency(hz: number): Promise<void>;
  setMode(m: Mode): Promise<void>;
  setPtt(on: boolean): Promise<void>;
  setPower(w: number): Promise<void>;
  /** Ask the radio for its power setting now (it may have been changed on the radio's own knob). */
  readPower?(): Promise<void>;
  /** The radio's own transmit time-out timer, in minutes (0 = off); null where it can't be read over CAT. */
  readTxTimeout?(): Promise<number | null>;
  /** Set the radio's own transmit time-out timer (minutes, 0 = off). */
  setTxTimeout?(min: number): Promise<void>;
  selectVfo(v: 'A' | 'B'): Promise<void>;
  swapVfo(): Promise<void>;
  tune(): Promise<void>;
  sendCw?(text: string): Promise<void>;
  setKeySpeed?(wpm: number): Promise<void>;
  /** CW pitch / offset (Hz), where the radio takes it over CAT. */
  setCwPitch?(hz: number): Promise<void>;
  /** Receive filter width (Hz) for the current mode (the radio picks its nearest width). */
  setFilterHz?(hz: number): Promise<void>;
  /** Play / stop the radio's own voice memory (DVS) channel 1–5. */
  playVoice?(channel: number): Promise<void>;
  stopVoice?(): Promise<void>;
  /** Extra controls for the rig panel (may depend on the current mode). */
  controls?(): RigControl[];
  readControls?(): Promise<Record<string, number>>;
  setControl?(id: string, value: number): Promise<void>;
  /** Radios that make the FT8 signal themselves from its 79 tones (UV-K5 CEC): one transmission, sent at once. */
  sendFt8Tones?(tones: number[], audioHz: number): Promise<void>;
  /** A radio that beacons WSPR itself from a stored message (UV-K5 CEC): store it; the operator starts it on the radio. */
  saveWspr?(symbols: number[], audioHz: number, name: string): Promise<void>;
  /** The same radio, sending one WSPR transmission at once (UV-K5 CEC from its FT8 screen: call at the start of the cycle). */
  sendWspr?(symbols: number[], audioHz: number): Promise<void>;
}

export interface SerialSettings {
  baudRate: number;
  stopBits: 1 | 2;
  usbVendorIds?: number[];
  /** Hold DTR high while open (the (tr)uSDX needs it). Otherwise DTR is held low. */
  dtr?: boolean;
  /** Hold RTS high while open (some interfaces take power from it). Otherwise RTS is held low: on many radios and
   *  interfaces (the (tr)uSDX, a Digirig) RTS keys the transmitter. */
  rts?: boolean;
  /** Remembered port to use without asking (Android: "vid:pid:port"). */
  portKey?: string;
}
