// Contest / run mode, in every mode: the contest's exchange with a serial number that counts up, a dupe check against
// the QSOs made since it started (same call, band and mode), and the exchange logged. CW: contest keys on F1–F8 (CQ,
// exchange, TU, my call, his call, QSO B4, AGN?, NR?). SSB: the exchange to read out.
// Keyboard digital modes (RTTY…): contest macros.
import { bandOf } from './bands';
import { CAL_DEFS, cqZoneOfState } from './calendar';
import type { Qso } from './log/qso';

export interface CwContest {
  on: boolean;
  /** The contest's name and its Cabrillo CONTEST: id ('' for your own). */
  name: string; contestId: string;
  /** What you send after their call: "5NN {NR}", "5NN {STATE}"… ({NR} is the serial number). */
  sent: string;
  /** The contest call, after CQ: TEST, or the contest's own (PDC, PCC, PRO CONTEST). {CQ} in the keys. */
  cq?: string;
  /** Search and pounce (answering others' CQs) instead of running (calling CQ): other keys, and Enter sends your call. */
  sp?: boolean;
  /** The next serial number. */
  nr: number;
  /** When it started (ISO): dupes count from here. */
  since: string;
}
export const defaultContest = (): CwContest => ({ on: false, name: '', contestId: '', sent: '5NN {NR}', cq: 'TEST', nr: 1, since: new Date().toISOString() });
/** The contest call in use: the contest's own, else TEST. */
export const contestCq = (c: CwContest | undefined) => (c?.cq ?? '').trim().toUpperCase() || 'TEST';

/** The word after CQ in FT8/FT4 for the contest in progress: its contest call when FT8/FT4 can carry it (1–4 letters,
 *  e.g. CQ PDC); '' when contest mode is off or the call is TEST or too long (CQ PRO CONTEST). */
export const ft8ContestWord = (c: CwContest | undefined): string => {
  const w = c?.on ? contestCq(c) : '';
  return w !== 'TEST' && /^[A-Z]{1,4}$/.test(w) ? w : '';
};
/** F1–F8 while the contest is on. */
export const CONTEST_KEYS: { label: string; text: string }[] = [
  { label: 'CQ', text: 'CQ {CQ} {MYCALL} {MYCALL} {CQ}' },
  { label: 'EXCH', text: '{CALL} {EXCH}' },
  { label: 'TU', text: 'TU {MYCALL}' },
  { label: 'MY', text: '{MYCALL}' },
  { label: 'HIS', text: '{CALL}' },
  { label: 'B4', text: 'QSO B4 TU' },
  { label: 'AGN', text: 'AGN?' },
  { label: 'NR?', text: 'NR?' },
];
/** F1–F8 in search-and-pounce: your call first, then the exchange (N1MM's S&P keys). */
export const CONTEST_KEYS_SP: { label: string; text: string }[] = [
  { label: 'MY', text: '{MYCALL}' },
  { label: 'EXCH', text: 'TU {EXCH}' },
  { label: 'TU', text: 'TU' },
  { label: 'HIS', text: '{CALL}' },
  { label: 'AGN', text: 'AGN?' },
  { label: 'NR?', text: 'NR?' },
  { label: 'B4', text: 'QSO B4' },
  { label: 'CQ', text: 'CQ {CQ} {MYCALL} {MYCALL} {CQ}' },
];
/** The contest macros beside RTTY and the keyboard modes, in search-and-pounce. */
export const DIGI_CONTEST_KEYS_SP = [
  { label: 'Call', text: '{CALL} DE {MYCALL} {MYCALL}' },
  { label: 'Exch', text: '{CALL} TU {EXCH} {EXCH}' },
  { label: 'TU', text: 'TU {MYCALL}' },
  { label: 'AGN', text: 'AGN AGN' },
];
/** Contests on the calendar (any mode: contest mode works on CW, SSB and the keyboard digital modes), with their
 *  exchange (the Cabrillo export's) and contest call, for the contest picker. */
export function cwContestPresets(state: string, kind?: ModeKind | 'ft8'): { id: string; name: string; sent: string; cq: string }[] {
  return CAL_DEFS.filter((c) => c.cabrillo && c.kind !== 'mine' && (!kind || contestFitsKind(c.modes, kind))).map((c) => {
    const tpl = (state ? c.cab?.sent : c.cab?.dxSent ?? c.cab?.sent) ?? '{SERIAL}';
    const ex = tpl.replace(/\{SERIAL\}/g, '{NR}').replace(/\{CALL\}/g, '{MYCALL}').replace(/\{NAME\}/g, '{MYNAME}').replace(/\{GRID\}/g, '{MYGRID}')
      .replace(/\{CQZ\}/g, cqZoneOfState(state) || '{CQZ}');
    return { id: c.cabrillo!, name: c.name, sent: `${c.cab?.noRst ? '' : '5NN '}${ex}`.trim(), cq: (c.cq ?? 'TEST').toUpperCase() };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
/** A contest's modes take in this kind of mode: CW, phone, or the keyboard digital modes (RTTY, PSK…). FT8/FT4-only
 *  contests (FT4 Field Day, WW Digi) belong to the FT8/FT4 screen, not to the CW panel or the RTTY macros. */
export function contestFitsKind(modes: readonly string[], kind: ModeKind | 'ft8'): boolean {
  if (kind === 'cw') return modes.includes('CW');
  if (kind === 'phone') return modes.includes('SSB') || modes.includes('FM');
  if (kind === 'ft8') return modes.includes('FT8/FT4');
  return modes.includes('RTTY') || (modes.includes('Digital') && !(modes.includes('FT8/FT4') && modes.length === 2));
}
/** Phone, CW or digital (for the report in the exchange: 59, 5NN, 599). */
export type ModeKind = 'phone' | 'cw' | 'digi';
export const modeKind = (mode: string): ModeKind => (/^(SSB|USB|LSB|AM|FM|DV)$/i.test(mode) ? 'phone' : /^CW/i.test(mode) ? 'cw' : 'digi');
/** The exchange as sent in this kind of mode: the "5NN" written for CW becomes 59 on phone and 599 on digital. */
export const exchangeFor = (sent: string, kind: ModeKind) => (kind === 'cw' ? sent : sent.replace(/^5NN\b/i, kind === 'phone' ? '59' : '599'));
/** What's logged as sent (STX): the exchange without the report. */
export const stxOf = (exch: string) => exch.replace(/^(5NN|599|59)\s*/i, '').trim();
/** Contest macros for the keyboard digital modes (RTTY contest style: short, the exchange twice). */
export const DIGI_CONTEST_KEYS = [
  { label: 'CQ', text: 'CQ {CQ} {MYCALL} {MYCALL} CQ' },
  { label: 'Exch', text: '{CALL} {EXCH} {EXCH} {CALL}' },
  { label: 'TU', text: 'TU {MYCALL} {CQ}' },
  { label: 'AGN', text: 'AGN AGN' },
];
/** A serial number as sent: at least three digits (001). */
export const fmtNr = (n: number) => String(Math.max(1, n)).padStart(3, '0');
/** Worked already in this contest: the same call, band and mode since it started. */
export function contestDupe(qsos: Qso[], c: CwContest, call: string, freqHz: number, mode = 'CW'): Qso | undefined {
  const band = bandOf(freqHz)?.name;
  const u = call.trim().toUpperCase();
  return u ? qsos.find((q) => q.timeOn >= c.since.slice(0, 16) && q.call.toUpperCase() === u && bandOf(q.freqHz)?.name === band && q.mode === mode) : undefined;
}
