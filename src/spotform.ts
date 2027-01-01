// The spot window's Band picker (Jan 2027): picking a band fills the frequency you're likely to be on there. No DOM.
import { BANDS, bandOf, CW_SEGMENTS, FT4_FREQS, FT8_FREQS, otherFreqs } from './bands';

/** The modes the spot window offers (the current one is added if it isn't here). */
export const SPOT_MODES = ['CW', 'SSB', 'FT8', 'FT4', 'AM', 'FM', 'RTTY', 'PSK31', 'JS8', 'OLIVIA'];
/** The bands a spot can be on (HF, 6 m and up). */
export const SPOT_BANDS = BANDS.map((b) => b.name);
export const bandLabel = (name: string) => (name === '70c' ? '70 cm' : `${name} m`);

/**
 * A frequency (Hz) to spot on a band: where you last logged a QSO on it in this mode (today's activation first,
 * then any time), else where that mode usually is on that band. The person can still type over it.
 */
export function freqForBand(band: string, mode: string, qsos: { freqHz: number; mode: string; timeOn: string }[]): number | null {
  const b = BANDS.find((x) => x.name === band);
  if (!b) return null;
  const sameMode = (q: { mode: string }) => (mode === 'SSB' ? /^(SSB|USB|LSB)$/.test(q.mode) : q.mode === mode);
  const onBand = qsos.filter((q) => q.freqHz && bandOf(q.freqHz)?.name === band && sameMode(q));
  if (onBand.length) return onBand.reduce((a, q) => (q.timeOn > a.timeOn ? q : a)).freqHz;
  if (mode === 'FT8' && FT8_FREQS[band]) return FT8_FREQS[band];
  if (mode === 'FT4' && FT4_FREQS[band]) return FT4_FREQS[band];
  if (mode === 'CW' && CW_SEGMENTS[band]) return CW_SEGMENTS[band].start;
  const other = otherFreqs(mode)?.dials[band];
  if (other) return other;
  return b.start;
}
