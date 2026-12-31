// Where you may transmit: the band's allocation in your IARU region (region.ts), and your licence (Settings → Station →
// Licence). A US class adds the FCC Part 97.301/97.305 segments: CW anywhere in your segments, data (FT8, RTTY, PSK…)
// only in the CW/data segments, phone only in the phone segments. Canada, the UK and New Zealand regulate bands, not
// modes (their band plans are voluntary): those licences check which bands the class may use. Elsewhere, until someone
// writes it up, the check is your region's band edges.
import { bandOf } from './bands';
import { allocation, currentRegion } from './region';

type UsLicence = 'tech' | 'general' | 'extra';
export type Licence = UsLicence | 'CA-basic' | 'CA-honours' | 'CA-advanced' | 'GB-foundation' | 'GB-intermediate' | 'GB-full' | 'NZ-new' | 'NZ-general';
interface OtherLicence { name: string; who: string; /** Bands below this are off limits (Canada's Basic: above 30 MHz only). */ minHz?: number; /** Ranges off limits. */ notHz?: [number, number][]; why?: string; maxW?: number }
const OTHER: Record<Exclude<Licence, UsLicence>, OtherLicence> = {
  'CA-basic': { name: 'Canada Basic', who: 'a Canadian Basic operator', minHz: 30e6, why: 'Basic qualification alone is for bands above 30 MHz (Basic with Honours, Morse or Advanced opens HF)' },
  'CA-honours': { name: 'Canada Basic with Honours', who: 'a Canadian Basic with Honours operator' },
  'CA-advanced': { name: 'Canada Advanced', who: 'a Canadian Advanced operator' },
  'GB-foundation': { name: 'UK Foundation', who: 'a UK Foundation licensee', maxW: 25 },
  'GB-intermediate': { name: 'UK Intermediate', who: 'a UK Intermediate licensee', maxW: 100 },
  'GB-full': { name: 'UK Full', who: 'a UK Full licensee', maxW: 1000 },
  'NZ-new': { name: 'New Zealand (first 3 months)', who: 'a new New Zealand operator', notHz: [[5e6, 25e6]], why: 'HF between 5 and 25 MHz opens after 3 months and 50 logged contacts' },
  'NZ-general': { name: 'New Zealand General', who: 'a New Zealand operator' },
};
/** The licences offered in Settings → Station, by country. */
export const LICENCE_CHOICES: { country: string; ids: Licence[] }[] = [
  { country: 'United States', ids: ['tech', 'general', 'extra'] },
  { country: 'Canada', ids: ['CA-basic', 'CA-honours', 'CA-advanced'] },
  { country: 'United Kingdom', ids: ['GB-foundation', 'GB-intermediate', 'GB-full'] },
  { country: 'New Zealand', ids: ['NZ-new', 'NZ-general'] },
];
export const isUsLicence = (l: string | undefined): l is UsLicence => l === 'tech' || l === 'general' || l === 'extra';
/** A licence's power limit (W), where the licence sets one we know. */
export const licenceMaxW = (l: Licence | undefined | '') => (l && !isUsLicence(l) ? OTHER[l]?.maxW : undefined);

/**
 * US stations in Hawaii, Alaska west of 130° W and the Pacific territories (ITU Region 2 west of 130° W or south of
 * 20° N), and those in Regions 1 and 3, may also use phone on 7.075–7.100 MHz (General and above; § 97.307(f)(11)).
 */
let usPacific = false;
export function setPrivilegeLocation(lat: number | null, lon: number | null) {
  usPacific = currentRegion() !== 2 || (lat !== null && lon !== null && (lon < -130 || lat < 20));
}
export type TxKind = 'cw' | 'data' | 'phone';
type Seg = [lo: number, hi: number, kinds: string]; // kinds: c = CW, d = data, p = phone
const k = (n: number) => n * 1000;
// kHz. Each band's segments for the class; a band missing = no privileges there.
const US: Record<UsLicence, Record<string, Seg[]>> = {
  extra: {
    '160': [[1800, 2000, 'cdp']], '80': [[3500, 3600, 'cd'], [3600, 4000, 'cp']], '60': [[5330.5, 5406.5, 'cdp']],
    '40': [[7000, 7125, 'cd'], [7125, 7300, 'cp']], '30': [[10100, 10150, 'cd']], '20': [[14000, 14150, 'cd'], [14150, 14350, 'cp']],
    '17': [[18068, 18110, 'cd'], [18110, 18168, 'cp']], '15': [[21000, 21200, 'cd'], [21200, 21450, 'cp']],
    '12': [[24890, 24930, 'cd'], [24930, 24990, 'cp']], '10': [[28000, 28300, 'cd'], [28300, 29700, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
  general: {
    '160': [[1800, 2000, 'cdp']], '80': [[3525, 3600, 'cd'], [3800, 4000, 'cp']], '60': [[5330.5, 5406.5, 'cdp']],
    '40': [[7025, 7125, 'cd'], [7175, 7300, 'cp']], '30': [[10100, 10150, 'cd']], '20': [[14025, 14150, 'cd'], [14225, 14350, 'cp']],
    '17': [[18068, 18110, 'cd'], [18110, 18168, 'cp']], '15': [[21025, 21200, 'cd'], [21275, 21450, 'cp']],
    '12': [[24890, 24930, 'cd'], [24930, 24990, 'cp']], '10': [[28000, 28300, 'cd'], [28300, 29700, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
  tech: {
    '80': [[3525, 3600, 'c']], '40': [[7025, 7125, 'c']], '15': [[21025, 21200, 'c']],
    '10': [[28000, 28300, 'cd'], [28300, 28500, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
};
const CLASS_NAME: Record<UsLicence, string> = { tech: 'Technician', general: 'General', extra: 'Amateur Extra' };
/** A class's US segments on a band, with the Pacific 40 m phone allowance where it applies. */
function usSegs(l: UsLicence, band: string): Seg[] | undefined {
  const segs = US[l][band];
  if (!segs || band !== '40' || l === 'tech' || !usPacific) return segs;
  return [...segs, [7075, 7100, 'p']];
}
const KIND_NAME: Record<TxKind, string> = { cw: 'CW', data: 'data (digital modes)', phone: 'phone' };
const mhz = (hz: number) => (hz / 1e6).toFixed(3).replace(/0$/, '');

/** The frequencies a transmission covers: the dial for CW, the passband on the sideband side for SSB and data. */
export function txSpan(dialHz: number, mode: string): [number, number] {
  if (mode.startsWith('CW')) return [dialHz, dialHz];
  if (mode === 'LSB' || mode === 'DATA-L') return [dialHz - 2800, dialHz];
  if (mode === 'AM' || mode.startsWith('FM')) return [dialHz - 3000, dialHz + 3000];
  return [dialHz, dialHz + 2800];
}
/** CW, data or phone, from the radio's mode and whether a digital mode is sending. */
export function txKindOf(mode: string, digital: boolean): TxKind {
  if (mode.startsWith('CW')) return 'cw';
  if (digital || mode.startsWith('DATA') || mode === 'RTTY' || mode === 'PKT') return 'data';
  return 'phone';
}

/**
 * Why transmitting here would be outside your privileges, or null if it's fine. Without a licence class only the
 * band's allocation in your region is checked.
 */
export function privilegeProblem(licence: Licence | undefined | '', dialHz: number, mode: string, kind: TxKind): string | null {
  if (!dialHz) return null;
  const [lo, hi] = txSpan(dialHz, mode);
  const band = bandOf(dialHz);
  if (!band) return `${mhz(dialHz)} MHz isn't in an amateur band.`;
  const a = allocation(band.name);
  if (!a) return `${band.name} m isn't an amateur band in your IARU region (Settings → Station → Region).`;
  if (lo < a.lo || hi > a.hi) return `${mhz(dialHz)} MHz ${mode} goes outside the ${band.name} m band in your IARU region (${mhz(a.lo)}–${mhz(a.hi)} MHz).`;
  if (!licence) return null;
  if (!isUsLicence(licence)) {
    const o = OTHER[licence];
    if (!o) return null;
    if (o.minHz && lo < o.minHz) return `${band.name} m isn't open to ${o.who}: ${o.why ?? ''}.`;
    if (o.notHz?.some(([a, b]) => hi > a && lo < b)) return `${band.name} m isn't open to ${o.who} yet: ${o.why ?? ''}.`;
    return null;
  }
  const segs = usSegs(licence, band.name);
  const who = `a US ${CLASS_NAME[licence]}`;
  if (!segs) return `${who} has no privileges on ${band.name} m.`;
  const c = kind === 'cw' ? 'c' : kind === 'data' ? 'd' : 'p';
  const fits = segs.filter((s) => s[2].includes(c));
  if (fits.some(([sl, sh]) => lo >= k(sl) && hi <= k(sh))) return null;
  const where = fits.length ? ` (${fits.map(([sl, sh]) => `${mhz(k(sl))}–${mhz(k(sh))}`).join(', ')} MHz)` : '';
  return fits.length
    ? `${mhz(dialHz)} MHz is outside ${who}'s ${KIND_NAME[kind]} privileges on ${band.name} m${where}.`
    : `${who} has no ${KIND_NAME[kind]} privileges on ${band.name} m.`;
}

/**
 * Could you answer this spot? Why not (the same reason as for transmitting there), or null. The spot's mode gives the
 * kind (CW, phone or data) and the sideband: LSB below 10 MHz for phone, USB for data. Unknown modes aren't judged.
 */
export function spotPrivilegeProblem(licence: Licence | undefined | '', sp: { freqHz: number; mode: string }): string | null {
  const m = (sp.mode || '').toUpperCase();
  if (!m || m === 'OTHER') return null;
  const phone = ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV'].includes(m);
  const kind: TxKind = m === 'CW' ? 'cw' : phone ? 'phone' : 'data';
  const radioMode = kind === 'cw' ? 'CW' : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : m === 'LSB' || (phone && m !== 'USB' && sp.freqHz < 10e6 && !(sp.freqHz >= 5.33e6 && sp.freqHz <= 5.41e6)) ? 'LSB' : 'USB';
  return privilegeProblem(licence, sp.freqHz, radioMode, kind);
}

/**
 * Where on this band you may transmit this kind of signal (Hz), for the band map: your licence class's segments, or
 * with no class set, the whole band in your region. Plus the band's edges in your region.
 */
export function privilegeRanges(licence: Licence | undefined | '', bandName: string, kind: TxKind): { edges: [number, number] | null; ok: [number, number][] } {
  const a = allocation(bandName);
  if (!a) return { edges: null, ok: [] };
  if (!licence) return { edges: [a.lo, a.hi], ok: [[a.lo, a.hi]] };
  if (!isUsLicence(licence)) {
    const o = OTHER[licence];
    if (o && ((o.minHz && a.lo < o.minHz) || o.notHz?.some(([x, y]) => a.hi > x && a.lo < y))) return { edges: [a.lo, a.hi], ok: [] };
    return { edges: [a.lo, a.hi], ok: [[a.lo, a.hi]] };
  }
  const c = kind === 'cw' ? 'c' : kind === 'data' ? 'd' : 'p';
  const ok = (usSegs(licence, bandName) ?? []).filter((s) => s[2].includes(c)).map(([lo, hi]) => [Math.max(k(lo), a.lo), Math.min(k(hi), a.hi)] as [number, number]).filter(([lo, hi]) => hi > lo);
  // Neighbouring segments that both allow it read as one.
  const merged: [number, number][] = [];
  for (const r of ok.sort((x, y) => x[0] - y[0])) { const last = merged.at(-1); if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]); }
  return { edges: [a.lo, a.hi], ok: merged };
}
export const KIND_LABEL: Record<TxKind, string> = { cw: 'CW', data: 'data', phone: 'phone' };
export const licenceName = (l: Licence) => (isUsLicence(l) ? `US ${CLASS_NAME[l]}` : OTHER[l]?.name ?? l);

/** A spot saying the station listens elsewhere ("UP 5", "QSX 7.195", "split"): you'd answer on another frequency. */
export const isSplitSpot = (comment: string | undefined) => /\b(UP\s*\d*|QSX\b|SPLIT|LSN|LISTENING)\b/i.test(comment ?? '');
/**
 * Could you answer this spot, given that the station listens elsewhere? A split spot (UP, QSX…) is fine when you may
 * transmit that mode somewhere on its band: 'split'. Otherwise the reason it's outside your privileges, or null.
 */
export function spotAnswerable(licence: Licence | undefined | '', sp: { freqHz: number; mode: string; comment?: string }): { why: string | null; split: boolean } {
  const why = spotPrivilegeProblem(licence, sp);
  if (!why || !isSplitSpot(sp.comment)) return { why, split: false };
  const band = bandOf(sp.freqHz);
  const m = (sp.mode || '').toUpperCase();
  const kind: TxKind = m === 'CW' ? 'cw' : ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV'].includes(m) ? 'phone' : 'data';
  return band && privilegeRanges(licence, band.name, kind).ok.length ? { why: null, split: true } : { why, split: false };
}
