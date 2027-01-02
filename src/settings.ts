import { defaultBackup, type BackupSettings } from './backup';
import { defaultLayout, type LayoutSettings } from './layout';
import { defaultUploads, type UploadSettings } from './net/uploads';
import { defaultAlerts, type AlertSettings } from './alerts';
import { defaultHide, type HideOpts } from './spots/hide';
import type { EventDef } from './events';
import { canonRef, canonSig } from './programs';
import { applyRegion, currentRegion, regionFor } from './region';
import { setPrivilegeLocation } from './privileges';
import { gridToLatLon } from './geo';
// Small persisted settings store (per device, per browser).
/** The computer apps (Mac; Windows and Linux later). */
export interface DesktopSettings {
  /** Frequency and activation count in the Mac menu bar, with Spot me and Log. */
  menuBar: boolean;
  /** The Mac checks (radio port, microphone, TQSL) have been shown once. */
  checked: boolean;
}
export const defaultDesktop = (): DesktopSettings => ({ menuBar: false, checked: false });
export interface PhoneSettings {
  /** Keep the radio, spots, decoding and logging going with the screen off (shows a notification). */
  keepRunning: boolean;
  /** Stop transmitting when the app goes to the background or the screen locks (a phone call always stops it). */
  unkeyOnBackground: boolean;
  /** Battery saver: 'auto' below 30% when not charging. Slower spot refresh and waterfall. */
  batterySaver: 'off' | 'auto' | 'on';
  /** Tabs along the bottom on narrow screens. */
  tabs: boolean;
  /** Vibrate when a QSO is logged and for alerts. */
  haptics: boolean;
  /** Suggest nearby parks and summits when Activate opens with nothing set. */
  nearbyOnActivate: boolean;
  /** Bluetooth serial adapter for CAT (address), when the radio connects over Bluetooth. */
  btAddress: string;
  btName: string;
  /** Volume keys: change the volume (off), tune the radio, or hold for PTT. */
  volumeKeys: 'off' | 'tune' | 'ptt';
  /** A headset or Bluetooth button toggles PTT. */
  headsetPtt: boolean;
  /** Connect when the radio's USB cable is plugged in. */
  autoConnectUsb: boolean;
  /** Use the phone's wallpaper colors (Android 12+). */
  materialYou: boolean;
  /** Say when a newer version is out. */
  updateCheck: boolean;
  /** Connect over Bluetooth instead of USB. */
  useBluetooth: boolean;
  /** Which USB sound card carries the radio's audio when several are plugged in (Android). Unset: the first one. */
  usbCard?: { address: string; name: string };
}
export const defaultPhone = (): PhoneSettings => ({ keepRunning: true, unkeyOnBackground: true, batterySaver: 'auto', tabs: true, haptics: true, nearbyOnActivate: true, btAddress: '', btName: '', useBluetooth: false, volumeKeys: 'off', headsetPtt: false, autoConnectUsb: true, materialYou: false, updateCheck: true });

export interface Settings {
  myCall: string;
  myState: string;
  /** The operator's first name, for macros ({MYNAME}) and contest exchanges. */
  myName?: string;
  park: string;
  baudRate: number;
  /** Radio USB audio sample rate in Hz; 0 = automatic. */
  audioRate: number;
  /** Ask before transmitting digital or CW above this power (W); 0 = half the radio's maximum. */
  powerWarnW?: number;
  /** TX power (W) saved with QSOs when the radio's can't be read; unset = leave it out. */
  defaultPowerW?: number;
  /** Station details saved with each QSO (ADIF MY_RIG / MY_ANTENNA); the rig defaults to the radio model. */
  myRig?: string;
  myAntenna?: string;
  /** The antenna while activating, if not the one above (set on the Activate page). */
  /** No longer used (the Activate page's antenna box was taken out). */
  activationAntenna?: string;
  stopBits: 1 | 2;
  cwSlot: 1 | 2 | 3 | 4 | 5;
  macros: { label: string; text: string }[];
  /** CW contest / run mode (cwcontest.ts). */
  cwContest?: import('./cwcontest').CwContest;
  bandMemory: Record<string, { hz: number; mode: string }>;
  /** "Other radio (no CAT)": its name, bands, modes and power. */
  manualRig?: import('./radio/manual').ManualRigSettings;
  /** SSB, CW or Digital (the menu left of the band menu). */
  opMode?: 'ssb' | 'cw' | 'digi';
  /** Where CW was last used on each band (the CW panel goes back there). */
  cwFreqs?: Record<string, number>;
  keepAwake: boolean;
  myGrid: string;
  /** IARU region for band edges and digital frequencies: 1, 2 or 3; unset or 0 = from the grid (region.ts). */
  region?: number;
  /** US licence class for the transmit privilege check (privileges.ts); unset = only the region's band edges. */
  licence?: import('./privileges').Licence;
  mySig: string;          // legacy (pre-0.4); migrated into activations
  activations: { sig: string; ref: string }[];
  spotting: { hotaKey: string; spotholeKey: string; gmaPassword: string; tilesPin: string; comment: string; clusterOn: boolean; clusterHost: string; clusterPort: number; spottedHamKey?: string; spottedHamOn?: boolean; spottedHamFeed?: boolean; parcKey?: string };
  display: { base: number; log: number; table: number; freq: number; /** The log bar at the bottom of the main screen (missing = shown). */ logBar?: boolean; /** Menu bar text (px); 0 = same as text. */ menu?: number; font: 'system' | 'rounded' | 'mono'; poUnit: 'pct' | 'w'; poFullW: number;
    /** Field mode: bigger text and higher contrast, for sunlight. */ field?: boolean;
    /** Colour-blind friendly colours: red-green (deuteranopia, protanopia) or blue-yellow (tritanopia). */ cvd?: 'off' | 'rg' | 'by';
    /** Switch theme from dusk to dawn where you are. */ autoNight?: boolean;
    /** The theme used after dark (default Dusk), and how much to darken the screen then (0–70 %). */ nightTheme?: string; nightDim?: number;
    /** Warn when the radio's supply voltage drops below this (V); 0 = off. */ lowVolts?: number;
    /** The Activate page's highlight colour (#rrggbb); empty = the theme's accent. Text on it is black or white, whichever reads. */ actColor?: string };
  filtersCollapsed: boolean;
  /** A rotator to point the beam (rotator.ts): Hamlib rotctld over the network or a GS-232 controller on a serial port. */
  rotator?: import('./rotator').RotatorSettings;
  /** Keep the radio's receive audio with SSB / CW QSOs (qsoaudio.ts); off unless turned on. */
  qsoAudio?: import('./qsoaudio').QsoAudioSettings;
  thunder?: import('./ui/thundermon').ThunderSettings;
  /** autoFill: look QSOs logged offline up again once back online (log/fillin.ts); on unless false. */
  lookup: { primary: string; fallback: string; qrzUser: string; qrzPass: string; hamqthUser: string; hamqthPass: string; hamqthKey: string; autoFill?: boolean };
  udp: { enabled: boolean; host: string; port: number; clientId: string; sendStatus: boolean; sendDecodes?: boolean };
  /** N1MM Logger+-style UDP broadcasts (contactinfo for each QSO, RadioInfo), for programs made for N1MM. Off by default. */
  n1mm?: { enabled: boolean; host: string; port: number; radio: boolean };
  /** UV-K5 (CEC): where it was last (its VFO isn't read over the cable). */
  uvk5Freq?: number;
  /** UV-K5 (CEC): 10 m and 6 m allowed (an external low-pass / band-pass filter is fitted). Off by default. */
  uvk5HfBands?: boolean;
  /** How the UV-K5 sends WSPR: 'tw' its own T.WSPR beacon (default) or 'ft8' straight from its FT8 screen. */
  uvk5WsprWay?: 'tw' | 'ft8';
  /** Your country's WWFF log manager (the activation files' Email… step). */
  wwffLogEmail?: string;
  spots: { sigs: string[]; includeDx: boolean; /** Hide spots on bands the radio doesn't have (missing = on). */ rigBandsOnly?: boolean; /** Hide spots you couldn't answer (outside your privileges); otherwise they're dimmed. */ privHide?: boolean; currentBandOnly: boolean; modes: string[]; maxAgeMin: number; hideQrt: boolean; hide: HideOpts;
    /** How often spots are fetched (s); default 60. */ refreshSec?: number;
    /** Hide spots farther than this (in the units picked: mi or km); 0 = no limit. */ maxDist?: number };
  events: EventDef[];
  /** Logbooks besides the main one, and the one new QSOs go into ('' or unset = the main logbook). */
  logbooks?: import('./log/logbooks').LogbookDef[];
  activeBook?: string;
  /** Offer a logbook when an activation starts, even before you've made any logbooks. */
  offerActBooks?: boolean;
  /** The offer to set the radio's own TX time-out timer: 'never', or when "Not now" was pressed (ms). */
  totOffer?: 'never' | number;
  /** Offer to report an error when one happens (a bar with Report it: a GitHub issue to read and submit). Off by default. */
  crashOffer?: boolean;
  /** Keyboard shortcuts you changed (action → keys, see desktop.ts). */
  shortcuts?: Record<string, string>;
  /** Frequency memories (★ beside the frequency). */
  memories?: import('./memories').FreqMemory[];
  /** References to chase (☆ in the spot list): alerted when spotted, taken off when worked. */
  chase?: import('./chase').ChaseRef[];
  /** The wrap-up window after an event or contest you made QSOs in (unset = on). */
  wrapups?: boolean;
  /** How often the radio is read: fast 200 ms, normal (the radio's default), slow 500 ms, very slow 1 s. */
  pollRate?: 'fast' | 'normal' | 'slow' | 'vslow';
  /** Each radio's own sound card, by device name (audiorig.ts). */
  audioByRig?: Record<string, { in?: string; out?: string }>;
  waterfall: {
    show: boolean; height: number; source: string;
    /** Last mode used on the strip, and the keyboard modes' options. */
    mode?: string;
    kbd?: { psk: string; shift: number; baud: number; rev: boolean; olivia: string; /** MFSK16/32 or THOR8–22. */ mfsk?: string; /** Feld Hell text size: 2, 3, 4 = Small, Medium, Large. */ hellPx?: number; /** Feld Hell light text on dark instead of the paper look. */ hellDark?: boolean };
  };
  /** CW decoder under the CW keyboard / waterfall. */
  cwDecode: { on: boolean; afc: boolean; squelch?: number };
  /** CW practice window (ui/practice.ts). */
  cwPractice?: import('./ui/practice').PracticeSettings;
  settingsTab: string;
  companion: { enabled: boolean; wsjtxPort: number; js8Port: number; autoLog: boolean };
  mapOpts: MapOpts;
  /** Reopen the radio by itself when its USB connection drops (default on). */
  autoReconnect?: boolean;
  /** Hunter goals, the streak rule, and whether the goals strip shows above the spots. */
  goals?: import('./goals').Goal[];
  streakKind?: 'hunt' | 'any';
  goalStrip?: boolean;
  /** Activation summaries: one per outing (no gap over 3 h, across midnight UTC) or one per UTC day. Default outing. */
  sumBy?: 'outing' | 'day';
  /** CAT port: auto = use the last port that worked (ask if it's missing or fails), ask = always ask, fixed = the one picked in Settings. */
  catPort: CatPort;
  /** Radio tuning: the CW offset (pitch) and the filter widths set on mode changes. */
  tuning?: RadioTuning;
  /** The CW keyer: your key or paddle, the keyer, speed and the local sidetone. */
  cwKeyer?: CwKeyerSettings;
  /** Phone (Android app) behaviour. */
  phone: PhoneSettings;
  /** How keyboard CW is sent: the radio's keyer memory over CAT, or keying DTR/RTS on a second port. */
  cwKey: CwKey;
  /** The CAT port's DTR/RTS while open (most radios: both off). */
  serialLines?: SerialLines;
  /** How the transmitter is keyed (PTT). */
  ptt?: PttMethod;
  rig: RigModel;
  /** rigctld / FLRig: where it runs, and the radio's full power (rigctld gives power as 0–1). */
  netRig?: NetRig;
  /** Icom: CI-V address when it isn't the model's default. */
  civAddr?: number;
  ft8: Ft8Settings;
  ft8Mode: boolean;     // FT8 fills the screen
  esm: boolean;         // CW "Enter sends message"
  cwRepeatSec: number;  // CW auto-CQ interval (start to start)
  vk: { source: 'auto' | 'dvs' | 'clips'; labels: string[]; level: number; repeatSec: number };
  alerts: AlertSettings;
  psk: { upload: boolean; antenna: string; /** Report decoded WSPR stations to WSPRnet. */ wsprnet?: boolean };
  /** The fldigi bridge: where fldigi's XML-RPC server is, whether DitDahDeck keys the radio, the last mode. */
  fldigi?: { host: string; keyRadio: boolean; modem?: string };
  bandMapZoom: number;
  profiles: RigProfile[];
  uploads: UploadSettings;
  desktop: DesktopSettings;
  sync: import('./sync/engine').SyncSettings;
  /** Anonymous usage reports (asked once; this device only). */
  stats?: import('./usage').UsageSettings;
  theme: { id: string; accent: string };
  layout: LayoutSettings;
  activeProfile: string;
  /** Distances in miles or kilometres. */
  units: 'mi' | 'km';
  /** Logbook view: columns shown, map side by side, duplicate rule. */
  logView: LogViewSettings;
  /** Sizes of draggable borders (key → % or px), saved per device. */
  splits: Record<string, number>;
  /** Automatic log backups. */
  backup: BackupSettings;
  /** First-run setup finished or skipped. */
  setupDone?: boolean;
  /** Auto-tune on band change and power per mode (rigauto.ts). */
  rigAuto?: import('./rigauto').RigAutoSettings;
}

export const LOG_COLUMNS: { id: string; label: string }[] = [
  { id: 'date', label: 'Date' }, { id: 'time', label: 'Time' }, { id: 'call', label: 'Callsign' }, { id: 'freq', label: 'Frequency' },
  { id: 'band', label: 'Band' }, { id: 'mode', label: 'Mode' }, { id: 'sent', label: 'Sent RST' }, { id: 'rcvd', label: 'Rcvd RST' },
  { id: 'power', label: 'Power' }, { id: 'grid', label: 'Grid' }, { id: 'state', label: 'State' }, { id: 'country', label: 'Country' },
  { id: 'name', label: 'Name' }, { id: 'dist', label: 'Distance' }, { id: 'ref', label: 'Program / Ref' }, { id: 'myref', label: 'My activation' },
  { id: 'status', label: 'Uploads' }, { id: 'notes', label: 'Notes' },
];
export interface LogViewSettings {
  cols: string[];
  /** Map and Logbook can be shown side by side. */
  together: boolean;
  /** Logbook currently shown beside the map. */
  dualLog: boolean;
  /** Duplicates must also match band and mode. */
  dupBandMode: boolean;
  /** With Map + Logbook together: the logbook to the right of the map, or below it. */
  place?: 'right' | 'below';
}
export const defaultLogView = (): LogViewSettings => ({
  cols: ['time', 'call', 'freq', 'mode', 'sent', 'rcvd', 'dist', 'ref', 'status', 'notes'], together: true, dualLog: false, dupBandMode: false,
});

export type RigModel = 'ft710' | 'ft891' | 'ft991' | 'ftdx10' | 'ftdx101d' | 'ftdx101mp' | 'ftx1' | 'ft817' | 'ft857' | 'ft897' | 'g90' | 'x6100' | 'x6200' | 'g106' | 'x5105' | 'ts480' | 'ts590' | 'ts890' | 'ts990' | 'kx2' | 'kx3' | 'k3' | 'k4' | 'qmx' | 'trusdx' | 'ic7300' | 'ic705' | 'ic7610' | 'ic9700' | 'ic7100' | 'rigctld' | 'flrig' | 'flex' | 'uvk5cec' | 'manual';
export interface NetRig { host: string; port: number; maxW: number }
export const NET_PORTS: Record<string, number> = { rigctld: 4532, flrig: 12345, flex: 4992 };
/** Radios reached over the network (rigctld, FLRig) rather than a serial port. */
export const isNetRig = (r: string) => r === 'rigctld' || r === 'flrig' || r === 'flex';
export const isIcom = (r: string) => /^ic\d/.test(r);
/** A saved setup: which radio, how it's connected, power and audio. */
/** What the map shows (Settings → Display). */
export interface MapOpts {
  spots: boolean;                 // spot markers
  spotModes: 'filters' | 'cw' | 'ssb' | 'data' | 'cw+ssb'; // which spots (beyond the spot filters)
  labels: boolean;                // callsign labels next to markers
  grids: 'off' | 'worked' | 'unworked' | 'both';
  greyline?: boolean;             // shade the night side
  qsos: 'off' | 'today' | 'activation' | 'all'; // my logged contacts with a known location
  range: number;                  // range rings (miles), 0 = off
  activity?: boolean;             // the band activity table under the map (missing = shown)
  /** Heard me on the map: colours for PSK Reporter receivers and RBN skimmers, and the line weight (missing = defaults). */
  heardPsk?: string;
  heardRbn?: string;
  heardLines?: 'thin' | 'bold' | 'off';
  /** Logged QSOs on the map (dots and lines), and the one(s) selected in the logbook (missing = defaults). */
  qsoColor?: string;
  qsoSelColor?: string;
}
export const HEARD_COLORS = { psk: '#4cc9f0', rbn: '#f5a524' };
export const QSO_COLORS = { qso: '#ffd166', sel: '#ff4fa3' };
export const defaultMapOpts = (): MapOpts => ({ spots: true, spotModes: 'filters', labels: false, grids: 'off', qsos: 'off', range: 0 });

export interface RadioTuning {
  /** CW offset (Hz): the pitch a CW signal is heard at when tuned in; sets the radio's CW pitch where it takes it over CAT. */
  cwOffset: number;
  /** Receive filter width (Hz) set when the radio goes to SSB, and to a data mode (FT8, PSK…); 0 = leave it. */
  ssbWidth: number;
  digiWidth: number;
}
export const defaultTuning = (): RadioTuning => ({ cwOffset: 600, ssbWidth: 2700, digiWidth: 3000 });
export interface CwKeyerSettings {
  /** Straight key, iambic paddle, or a bug (automatic dits, hand-sent dahs). */
  type: 'straight' | 'iambic' | 'bug';
  /** Iambic A, Iambic B, or Ultimatic (the last paddle pressed wins). */
  mode: 'A' | 'B' | 'U';
  swap: boolean;
  /** Where the key comes in: the keyboard / a USB paddle that types keys, or MIDI (e.g. a Vail adapter). */
  input: 'keys' | 'midi';
  /** The MIDI input to listen to ('' = any). */
  midiId: string;
  /** Keyer speed (WPM): also the radio's keyer speed where it takes it over CAT. */
  wpm: number;
  /** Local sidetone for keyboard CW on the air (CW practice always plays it). */
  sidetone: boolean;
  /** Sidetone pitch (Hz) and volume (0–1). */
  tone: number;
  volume: number;
}
export const defaultCwKeyer = (): CwKeyerSettings => ({ type: 'iambic', mode: 'A', swap: false, input: 'keys', midiId: '', wpm: 20, sidetone: false, tone: 600, volume: 0.5 });
/** Keyboard CW: the radio's keyer over CAT, a line of the CAT port (QMX "Key from USB DTR"), or a line of a second port. */
export interface CwKey { method: 'cat' | 'dtr' | 'rts' | 'cat-dtr' | 'cat-rts' | 'tone'; key: string; label: string }
/** What the CAT port's DTR and RTS lines do while it's open: the radio's usual (auto), held on, or held off. */
export interface SerialLines { dtr: 'auto' | 'on' | 'off'; rts: 'auto' | 'on' | 'off' }
/**
 * How DitDahDeck keys the transmitter: a CAT command (most radios), nothing (the audio interface's VOX keys it: a
 * SignaLink or the radio's VOX), a line of the CAT port, or a line of another serial port (a Digirig's RTS).
 */
export interface PttMethod { method: 'cat' | 'vox' | 'cat-rts' | 'cat-dtr' | 'port-rts' | 'port-dtr'; key: string; label: string }
export const defaultSerialLines = (): SerialLines => ({ dtr: 'auto', rts: 'auto' });
export const defaultPtt = (): PttMethod => ({ method: 'cat', key: '', label: '' });
/** The CAT port's line states when it opens: the setting, or the radio's need ((tr)uSDX: DTR on); off otherwise. */
export function lineStates(rig: RigModel, l: SerialLines | undefined, ptt?: PttMethod, cw?: CwKey): { dtr: boolean; rts: boolean } {
  const s = l ?? defaultSerialLines();
  const dtr = s.dtr === 'on' || (s.dtr === 'auto' && rig === 'trusdx');
  const rts = s.rts === 'on';
  // A line that keys PTT or CW always starts off.
  return { dtr: dtr && ptt?.method !== 'cat-dtr' && cw?.method !== 'cat-dtr', rts: rts && ptt?.method !== 'cat-rts' && cw?.method !== 'cat-rts' };
}
/** Which line a PTT or CW method uses, if any. */
export const methodLine = (m: string): 'dtr' | 'rts' | null => (/dtr$/.test(m) ? 'dtr' : /rts$/.test(m) ? 'rts' : null);
export interface CatPort { mode: 'auto' | 'ask' | 'fixed'; key: string; label: string }

export interface RigProfile {
  name: string; rig: RigModel; baudRate: number; stopBits: 1 | 2; cwSlot: 1 | 2 | 3 | 4 | 5; powerW?: number;
  ft8Input: string; ft8Output: string; ft8Level: number; cqMod: string; vkSource: 'auto' | 'dvs' | 'clips';
  catPort?: CatPort;
  cwKey?: CwKey;
  serialLines?: SerialLines;
  ptt?: PttMethod;
  manualRig?: import('./radio/manual').ManualRigSettings;
  netRig?: NetRig;
  civAddr?: number;
  /** Logged TX power when the radio's can't be read, and the power to ask about before CW/digital (W; 0 = none). Per radio. */
  defaultPowerW?: number;
  powerWarnW?: number;
  /** Station details saved with each QSO (MY_RIG, MY_ANTENNA). */
  myRig?: string;
  myAntenna?: string;
}
export const RIG_MODELS: { id: RigModel; label: string; baud: number; stopBits: 1 | 2; dataMode: 'DATA-U' | 'USB'; bands?: string[] }[] = [
  { id: 'ft710', label: 'Yaesu FT-710', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ft891', label: 'Yaesu FT-891', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ft991', label: 'Yaesu FT-991 / FT-991A', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'] },
  { id: 'ftdx10', label: 'Yaesu FTDX10', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ftdx101d', label: 'Yaesu FTDX101D', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ftdx101mp', label: 'Yaesu FTDX101MP', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ftx1', label: 'Yaesu FTX-1', baud: 38400, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'] },
  { id: 'ft817', label: 'Yaesu FT-817 / FT-818', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'] },
  { id: 'ft857', label: 'Yaesu FT-857', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'] },
  { id: 'ft897', label: 'Yaesu FT-897', baud: 38400, stopBits: 2, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6', '2', '70c'] },
  { id: 'g90', label: 'Xiegu G90', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10'] }, // U-D (firmware 1.8+; falls back to USB)
  { id: 'x6100', label: 'Xiegu X6100', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'x6200', label: 'Xiegu X6200', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'g106', label: 'Xiegu G106', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10'] },
  { id: 'x5105', label: 'Xiegu X5105', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ts480', label: 'Kenwood TS-480', baud: 57600, stopBits: 1, dataMode: 'USB', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ts590', label: 'Kenwood TS-590S / TS-590SG', baud: 115200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ts890', label: 'Kenwood TS-890S', baud: 115200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ts990', label: 'Kenwood TS-990S', baud: 115200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'kx2', label: 'Elecraft KX2', baud: 38400, stopBits: 1, dataMode: 'DATA-U', bands: ['80', '60', '40', '30', '20', '17', '15', '12', '10'] },
  { id: 'kx3', label: 'Elecraft KX3', baud: 38400, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'k3', label: 'Elecraft K3 / K3S', baud: 38400, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'k4', label: 'Elecraft K4', baud: 115200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'qmx', label: 'QRP Labs QMX / QMX+', baud: 38400, stopBits: 1, dataMode: 'USB' },
  { id: 'trusdx', label: '(tr)uSDX', baud: 115200, stopBits: 1, dataMode: 'USB', bands: ['80', '60', '40', '30', '20', '17', '15', '12', '10'] },
  { id: 'ic7300', label: 'Icom IC-7300', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ic705', label: 'Icom IC-705', baud: 19200, stopBits: 1, dataMode: 'DATA-U' },
  { id: 'ic7610', label: 'Icom IC-7610', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'ic9700', label: 'Icom IC-9700', baud: 19200, stopBits: 1, dataMode: 'DATA-U', bands: ['2', '70c'] },
  { id: 'ic7100', label: 'Icom IC-7100', baud: 19200, stopBits: 1, dataMode: 'DATA-U' },
  { id: 'rigctld', label: 'Hamlib rigctld (network: any Hamlib radio)', baud: 0, stopBits: 1, dataMode: 'DATA-U' },
  { id: 'flrig', label: 'FLRig (network: any FLRig radio)', baud: 0, stopBits: 1, dataMode: 'DATA-U' },
  { id: 'flex', label: 'FlexRadio 6000 / 8000 (network)', baud: 0, stopBits: 1, dataMode: 'DATA-U', bands: ['160', '80', '60', '40', '30', '20', '17', '15', '12', '10', '6'] },
  { id: 'uvk5cec', label: 'Quansheng UV-K5 with CEC firmware (FT8, WSPR)', baud: 57600, stopBits: 1, dataMode: 'USB', bands: ['2', '70c'] },
  { id: 'manual', label: 'Other radio, no CAT (Pebble HF, handhelds…)', baud: 9600, stopBits: 1, dataMode: 'USB' },
];
export const rigInfo = (id: RigModel) => RIG_MODELS.find((r) => r.id === id) ?? RIG_MODELS[0];

export interface Ft8Settings {
  /** List every digital mode, even those the radio set up can't use (an interface DitDahDeck can't see). */
  allModes?: boolean;
  /** The spots shown beside the Digital screen. */
  spotsWin?: boolean;
  /** Where the radio was the last time the Digital screen was used: going back there returns to it. */
  lastFreqHz?: number;
  other?: string;       // Digital screen in a keyboard/beacon mode (PSK31, RTTY, OLIVIA, HELL, FLDIGI, JS8, WSPR); '' = FT8/FT4
  /** Built-in JS8: speed and transmit offset. */
  js8?: { submode: 'Normal' | 'Fast' | 'Turbo' | 'Slow'; txHz: number; autoReply?: boolean; /** Acknowledge heartbeats (HEARTBEAT SNR), as JS8Call can; off by default. */ hbAck?: boolean; /** Send a heartbeat on a timer, in minutes (0 = off, the default; 10 at least). */ hbEvery?: number; info?: string; also?: '' | 'Normal' | 'Fast' | 'Turbo' | 'Slow' };
  input: string;        // audio input deviceId ('' = default)
  /** The input's name, to find it again if its id changes (Android, replugged USB). */
  inputLabel?: string;
  output: string;       // audio output deviceId ('' = default)
  level: number;        // TX audio level 0..1
  depth: 1 | 2 | 3;     // decoder depth
  txHz: number;         // TX audio offset
  holdTx: boolean;      // keep TX offset when answering (don't move to their frequency)
  /** DXpedition (Fox/Hound) mode, as a Hound: call above 1000 Hz, send R+rpt where the Fox called you, end at RR73. */
  hound?: boolean;
  maxRepeats: number;   // give up after this many unanswered transmissions
  autoLog: boolean;     // log automatically when the exchange completes
  cqMod: string;        // 'AUTO' (the program you're activating), '' (plain CQ), POTA, DX, NA…
  clockMs: number;      // manual clock correction
  hunt: import('./ft8/hunt').HuntMode;
  huntCustom?: import('./ft8/hunt').CustomHunt;
  huntProgram: string;  // '' = any program (for hunt = activators)
  autoCall: boolean;    // answer matching CQs automatically
  mode: 'FT8' | 'FT4' | 'MSK144' | 'Q65';
  /** Q65's period and tone spacing: '30A', '60B'… */
  q65?: string;
  wfPalette: string;    // waterfall colours (also the Waterfall strip)
  wfBright: number;     // dB added before colouring
  wfContrast: number;   // dB range from dark to bright
  wfLayout?: string;    // wf | scope | fill | spec (wfview.ts)
  wfSpecPct?: number;   // spectrum share of the height (%)
  wfSpeed?: string;     // slow | normal | fast
  wfSmooth?: number;    // 0 off, 1 some, 2 lots
  wfSlots?: boolean;    // FT8/FT4 slot lines (default on)
  wfLabels?: boolean;   // decoded FT8/FT4 messages written on the waterfall (default off)
  wfZoom?: number;      // Waterfall strip zoom: 1 = whole audio span, 2, 4, 8 (default 1)
  wfZoomBy?: Record<string, number>; // each Waterfall strip mode's own zoom ('voice' = SSB/CW, 'js8', 'wspr'…)
  wfCentre?: boolean;   // keep the selected frequency in the middle of the Waterfall strip (default on)
  logComment?: string;  // comment added to FT8/FT4 QSOs (default 'DitDahDeck FT8')
  logCommentOn?: boolean; // add it at all (default on)
  skipMin: number;      // how long a skipped / given-up station is left alone when hunting
  bandShow?: 'all' | 'cq' | 'cq73'; // Band activity filter
  /** Band activity "Only show" (any of) and "Hide worked" filters. */
  bandOnly?: ('newdxcc' | 'newgrid' | 'newband' | 'act' | 'newref')[];
  bandHideWkd?: 'off' | 'any' | 'band';
  /** How much Band activity to keep: 't5' = the last 5 minutes, 'l500' = the last 500 decodes (default 't5'). */
  bandKeep?: string;
  /** Band activity shows only what the Custom hunt would answer (plus stations calling you). */
  bandCustom?: boolean;
  /** Automatic Find spot: minutes between checks (0 = off). */
  autoLaneMin?: number;
  roster?: boolean;       // Band activity as a call roster (one line per station)
  rosterExpMin?: number;  // roster: drop stations not heard for this long
  rosterSort?: string; rosterDir?: 1 | -1;
  queueCallers?: boolean; // work stations that call while busy, in turn (default on)
  queueWhen?: 'now' | 'free'; // call a waiting station right away (default) or when they're free of another QSO
  followBand?: boolean;   // keep Band activity scrolled to the newest decodes
  followMine?: boolean;   // keep My activity scrolled to the newest line
  colors?: Partial<Record<import('./ft8/colors').ColorKey, import('./ft8/colors').ColorRule>>; // Band activity colours
}

const KEY = 'ditdahdeck.settings.v1';

export const defaults = (): Settings => ({
  myCall: '',
  myState: 'AZ',
  park: '',
  baudRate: 38400,
  audioRate: 0,
  stopBits: 2,
  cwSlot: 5,
  macros: [
    { label: 'CQ', text: 'CQ POTA CQ POTA DE {MYCALL} {MYCALL} K' },
    { label: 'Exch', text: '{CALL} TU 5NN {STATE} {STATE} BK' },
    { label: 'TU', text: 'TU 73 {MYCALL} POTA' },
    { label: 'AGN', text: 'AGN?' },
    { label: '?', text: '?' },
    { label: 'Call', text: '{MYCALL}' },
  ],
  bandMemory: {},
  keepAwake: true,
  phone: defaultPhone(),
  myGrid: '',
  mySig: 'POTA',
  activations: [],
  spotting: { hotaKey: '', spotholeKey: '', gmaPassword: '', tilesPin: '', comment: '', clusterOn: false, clusterHost: 've7cc.net', clusterPort: 23, spottedHamKey: '', spottedHamOn: false, spottedHamFeed: true },
  display: { base: 14, log: 14, table: 14, freq: 34, font: 'system', poUnit: 'w', poFullW: 0 },
  filtersCollapsed: false,
  lookup: { primary: 'spothole', fallback: 'hamdb', qrzUser: '', qrzPass: '', hamqthUser: '', hamqthPass: '', hamqthKey: '' },
  udp: { enabled: true, host: '127.0.0.1', port: 2237, clientId: 'DitDahDeck', sendStatus: false },
  spots: { sigs: [], includeDx: false, currentBandOnly: false, modes: [], maxAgeMin: 10, hideQrt: true, hide: defaultHide(), refreshSec: 60, maxDist: 0 },
  events: [],
  waterfall: { show: false, height: 140, source: '' },
  cwDecode: { on: true, afc: true },
  settingsTab: 'station',
  companion: { enabled: false, wsjtxPort: 2238, js8Port: 2242, autoLog: true },
  mapOpts: defaultMapOpts(),
  catPort: { mode: 'auto', key: '', label: '' },
  cwKey: { method: 'cat', key: '', label: '' },
  serialLines: defaultSerialLines(),
  ptt: defaultPtt(),
  rig: 'ft710',
  ft8Mode: false,
  esm: true,
  cwRepeatSec: 20,
  alerts: defaultAlerts(),
  psk: { upload: false, antenna: '' },
  bandMapZoom: 6,
  profiles: [],
  uploads: defaultUploads(),
  desktop: defaultDesktop(),
  sync: { on: false, device: '', secrets: false, email: '', lastAt: 0, lastNote: '' },
  theme: { id: 'dark', accent: '' },
  layout: defaultLayout(),
  activeProfile: '',
  units: 'mi',
  logView: defaultLogView(),
  splits: {},
  backup: defaultBackup(),
  vk: { source: 'auto', labels: ['CQ', 'Call', 'TU 73', 'QRZ?', 'Exch'], level: 0.5, repeatSec: 15 },
  ft8: { input: '', output: '', level: 0.3, depth: 2, txHz: 1500, holdTx: true, maxRepeats: 6, autoLog: true, cqMod: 'AUTO', clockMs: 0, hunt: 'off', huntProgram: '', autoCall: false, mode: 'FT8', wfPalette: 'classic', wfBright: 6, wfContrast: 36, skipMin: 30 },
});

/** Set when stored settings couldn't be read (shown once at start-up). */
export let settingsLoadNote = '';
/** Settings from storage, with the band tables switched to the user's IARU region (region.ts). */
export function load(): Settings {
  const s = loadStored();
  applyRegion(regionFor(s));
  privLocation(s);
  return s;
}
function loadStored(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = defaults();
      let p: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      try { p = JSON.parse(raw); if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('not settings'); }
      catch {
        // Unreadable: keep a copy before the defaults replace it.
        try { localStorage.setItem(`${KEY}.unreadable-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`, raw); } catch { /* full */ }
        settingsLoadNote = 'Your settings couldn\'t be read, so the defaults are in use. The old settings were kept aside (Settings → Advanced → Diagnostics).';
        return defaults();
      }
      const out: Settings = { ...d, ...p, udp: { ...d.udp, ...p.udp }, spots: { ...d.spots, ...p.spots }, spotting: { ...d.spotting, ...p.spotting } };
      if (!Array.isArray(p.activations) && p.park) out.activations = [{ sig: p.mySig || 'POTA', ref: p.park }];
      out.spots.sigs = out.spots.sigs.map((x) => (x === 'TOTA' ? 'Tiles' : x));
      out.spots.modes = out.spots.modes.filter((x) => x !== 'DATA');
      out.spots.hide = { ...d.spots.hide, ...p.spots?.hide };
      out.waterfall = { ...d.waterfall, ...p.waterfall };
      out.cwDecode = { ...d.cwDecode, ...p.cwDecode };
      out.companion = { ...d.companion, ...p.companion };
      out.mapOpts = { ...d.mapOpts, ...p.mapOpts };
      out.logView = { ...d.logView, ...p.logView };
      out.splits = { ...d.splits, ...p.splits };
      out.backup = { ...d.backup, ...p.backup };
      out.catPort = { ...d.catPort, ...p.catPort };
      out.cwKey = { ...d.cwKey, ...p.cwKey };
      out.serialLines = { ...defaultSerialLines(), ...p.serialLines };
      out.ptt = { ...defaultPtt(), ...p.ptt };
      if (out.udp.clientId === 'DitDeck') out.udp.clientId = 'DitDahDeck'; // renamed in 0.17.1
      if (!Array.isArray(out.events)) out.events = [];
      if (!Array.isArray(out.activations)) out.activations = [];
      out.activations = out.activations.filter((x) => x && typeof x.sig === 'string' && typeof x.ref === 'string');
      // "TILES" (from Put in an activation before Dec 2026) is "Tiles": spotting to Tiles and the uploads match on it.
      out.activations = out.activations.map((x) => ({ ...x, sig: canonSig(x.sig), ref: x.sig.trim() ? canonRef(x.sig, x.ref) : x.ref }));
      if (out.goals && !Array.isArray(out.goals)) out.goals = [];
      if (typeof out.myCall !== 'string') out.myCall = '';
      if (typeof out.myGrid !== 'string') out.myGrid = '';
      out.display = { ...d.display, ...p.display };
      out.lookup = { ...d.lookup, ...p.lookup };
      out.ft8 = { ...d.ft8, ...p.ft8 };
      out.vk = { ...d.vk, ...p.vk };
      out.alerts = { ...d.alerts, ...p.alerts, sounds: { ...d.alerts.sounds, ...p.alerts?.sounds } };
      out.psk = { ...d.psk, ...p.psk };
      out.uploads = { ...d.uploads, ...p.uploads };
      out.desktop = { ...defaultDesktop(), ...(p.desktop ?? {}) };
      out.sync = { ...d.sync, ...(p.sync ?? {}) };
      out.uploads.lotwKeyPassword = '';   // no longer used: TQSL asks for a certificate password itself
      out.theme = { ...d.theme, ...p.theme };
      out.layout = { ...d.layout, ...p.layout };
      out.phone = { ...d.phone, ...p.phone };
      if (!RIG_MODELS.some((r) => r.id === out.rig)) out.rig = 'ft710';
      return out;
    }
  } catch { /* storage unavailable */ }
  return defaults();
}

/** Where you are, for the privilege check (the US Pacific 40 m phone allowance). */
function privLocation(s: Settings) { const ll = s.myGrid ? gridToLatLon(s.myGrid) : null; setPrivilegeLocation(ll ? ll[0] : null, ll ? ll[1] : null); }
const saveListeners: (() => void)[] = [];
/** Called after every save (sync uses it to notice changes). */
export function onSettingsSaved(f: () => void) { saveListeners.push(f); }
export function save(s: Settings) {
  if (regionFor(s) !== currentRegion()) applyRegion(regionFor(s));
  privLocation(s);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  for (const f of saveListeners) { try { f(); } catch { /* a listener failed */ } }
}

export function expandMacro(text: string, s: Settings, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => {
    const key = k.toUpperCase();
    if (key === 'MYCALL') return s.myCall || 'NOCALL';
    if (key === 'PARK') return s.activations.map((a) => a.ref).join(' ');
    if (key === 'STATE') return s.myState;
    if (key === 'MYNAME') return (s.myName ?? '').trim().split(/\s+/)[0] ?? '';
    if (key === 'MYGRID') return (s.myGrid ?? '').slice(0, 4).toUpperCase();
    if (key === 'CQ' && vars.CQ === undefined) return s.cwContest?.on ? (s.cwContest.cq ?? '').trim().toUpperCase() || 'TEST' : 'TEST';
    return vars[key] ?? '';
  });
}

/** Activation references currently set (what you are activating right now). */
export const activeRefs = (s: Settings) => s.activations.filter((a) => a.sig && a.ref.trim());
export const activationLabel = (s: Settings) => activeRefs(s).map((a) => a.ref).join(', ');

/** The FT-817 / FT-818 / FT-857 / FT-897 (Yaesu's older binary CAT). */
export const isFt817Family = (id: string): id is 'ft817' | 'ft857' | 'ft897' => id === 'ft817' || id === 'ft857' || id === 'ft897';

/** "(tr)uSDX" sorts as "truSDX". */
const sortKey = (label: string) => label.replace(/[()]/g, '');
/** The radios in alphabetical order (as shown in Settings and setup), with "Other radio" last. */
export const RIG_MODELS_SORTED: typeof RIG_MODELS = [...RIG_MODELS].sort((a, b) =>
  a.id === 'manual' ? 1 : b.id === 'manual' ? -1 : sortKey(a.label).localeCompare(sortKey(b.label), 'en', { numeric: true, sensitivity: 'base' }));

/** The operating screen: SSB, CW or Digital. */
export type OpMode = 'ssb' | 'cw' | 'digi';

/** Settings → Radio → Polling: how often the radio is read, ms (undefined: the radio's own default, 200–300 ms). */
export const pollMsFor = (rate: string | undefined): number | undefined => (rate === 'fast' ? 200 : rate === 'slow' ? 500 : rate === 'vslow' ? 1000 : undefined);

/** Your rig and antenna for a QSO being logged (Settings → Radio, from the radio profile in use). */
export function stationFor(s: Settings): { myRig?: string; myAntenna?: string } {
  const rig = s.myRig || (s.rig !== 'manual' ? rigInfo(s.rig).label : s.manualRig?.name) || undefined;
  const ant = s.myAntenna || undefined; // (the Activate page's own antenna box was taken out Dec 30: use a radio profile)
  return { myRig: rig, myAntenna: ant };
}
