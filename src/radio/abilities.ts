// Which digital modes the radio set up in Settings → Radio can use. Some can't: the QMX (and QMX+) sends one tone at a
// time, so only single-tone (FSK) modes work, not PSK or Feld Hell; a radio without CAT may have no SSB or data mode;
// fldigi's modes need the desktop app. Radios that run hot on long transmissions, and radios that need an audio
// interface, get a note rather than a block. "Show every mode" in Settings → Digital turns all of it off.
import type { RigModel } from '../settings';

export type DigiMenuMode = 'FT8' | 'FT4' | 'PSK31' | 'PSK63' | 'PSK125' | 'RTTY' | 'OLIVIA' | 'HELL' | 'FLDIGI' | 'JS8' | 'WSPR';
export const DIGI_MENU_MODES: DigiMenuMode[] = ['FT8', 'FT4', 'PSK31', 'PSK63', 'PSK125', 'RTTY', 'OLIVIA', 'HELL', 'FLDIGI', 'JS8', 'WSPR'];
export interface ModeNote { off?: string; warn?: string }

/** Radios with no sound card of their own: digital modes need an interface (Digirig, SignaLink…) between radio and device. */
const NEEDS_INTERFACE = new Set<RigModel>(['ft891', 'ft817', 'ft857', 'ft897', 'g90', 'g106', 'x5105', 'ts480', 'kx2', 'kx3', 'k3']);
/** One tone at a time (the frequency of the audio is measured and sent as a carrier). */
const SINGLE_TONE = new Set<RigModel>(['qmx']);
const LONG_TX: DigiMenuMode[] = ['WSPR', 'JS8', 'RTTY', 'OLIVIA', 'HELL', 'PSK31', 'PSK63', 'PSK125'];

export function digiModeNotes(o: { rig: RigModel; manualModes?: string[]; platform: 'electron' | 'android' | 'web'; maxW?: number }): Partial<Record<DigiMenuMode, ModeNote>> {
  const out: Partial<Record<DigiMenuMode, ModeNote>> = {};
  const set = (m: DigiMenuMode, n: ModeNote) => { out[m] = { ...out[m], ...n }; };
  if (o.rig === 'manual' && o.manualModes && !o.manualModes.some((m) => m === 'USB' || m === 'LSB' || m.startsWith('DATA'))) {
    for (const m of DIGI_MENU_MODES) set(m, { off: 'This radio has no SSB or data mode (Settings → Radio → modes), so it can\'t send digital modes' });
    return out;
  }
  // UV-K5 (CEC firmware): it makes the FT8 signal itself from the tones; other modes would need audio, which it can't send.
  if (o.rig === 'uvk5cec') {
    for (const m of DIGI_MENU_MODES) if (m !== 'FT8' && m !== 'WSPR') set(m, { off: 'The UV-K5 (CEC firmware) transmits FT8 and WSPR only: it makes those signals itself and can\'t send audio' });
    set('WSPR', { warn: 'The UV-K5 beacons from a stored message: Start beacon stores yours in its WSPR slot 1 (from its FT8 screen), then on the radio open Menu → T.WSPR (MENU, MENU) and press 1 when the countdown says. T.WSPR uses the band the radio\'s VFO is on (2 m, or 10 m / 6 m with a filter)' });
    return out;
  }
  if (SINGLE_TONE.has(o.rig)) {
    for (const m of ['PSK31', 'PSK63', 'PSK125', 'HELL'] as DigiMenuMode[]) set(m, { off: 'The QMX sends one tone at a time, so it can\'t send PSK or Feld Hell (FT8, FT4, JS8, WSPR, RTTY and Olivia work)' });
    set('FLDIGI', { warn: 'Only fldigi\'s single-tone modes (MFSK, DominoEX, THOR, Olivia) work on the QMX' });
  }
  if (o.platform === 'web') set('FLDIGI', { off: 'fldigi needs the DitDahDeck app (Mac, Windows or Linux)' });
  if (o.platform === 'android') set('FLDIGI', { off: 'fldigi runs on a computer: use the Mac, Windows or Linux app' });
  if (NEEDS_INTERFACE.has(o.rig)) for (const m of DIGI_MENU_MODES) set(m, { warn: 'This radio has no sound card of its own: it needs an audio interface (Digirig, SignaLink…) picked in Settings → Radio → Audio' });
  if ((o.maxW ?? 0) >= 50) for (const m of LONG_TX) set(m, { warn: `${out[m]?.warn ? `${out[m]!.warn}. ` : ''}Long transmissions: keep the power well down from ${o.maxW} W (the Ask above check applies)` });
  return out;
}
