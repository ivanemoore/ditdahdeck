// Contest / run mode, in every mode: the contest's exchange with a serial number that counts up, a dupe check against
// the QSOs made since it started (same call, band and mode), and the exchange logged. CW: contest keys on F1–F8 (CQ,
// exchange, TU, my call, his call, QSO B4, AGN?, NR?). SSB: the voice messages on F1–F5 and the exchange to read out.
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
  /** The next serial number. */
  nr: number;
  /** When it started (ISO): dupes count from here. */
  since: string;
}
export const defaultContest = (): CwContest => ({ on: false, name: '', contestId: '', sent: '5NN {NR}', nr: 1, since: new Date().toISOString() });

/** F1–F8 while the contest is on. */
export const CONTEST_KEYS: { label: string; text: string }[] = [
  { label: 'CQ', text: 'CQ TEST {MYCALL} {MYCALL} TEST' },
  { label: 'EXCH', text: '{CALL} {EXCH}' },
  { label: 'TU', text: 'TU {MYCALL}' },
  { label: 'MY', text: '{MYCALL}' },
  { label: 'HIS', text: '{CALL}' },
  { label: 'B4', text: 'QSO B4 TU' },
  { label: 'AGN', text: 'AGN?' },
  { label: 'NR?', text: 'NR?' },
];
/** Contests on the calendar that have CW, with their exchange (the Cabrillo export's), for the contest picker. */
export function cwContestPresets(state: string): { id: string; name: string; sent: string }[] {
  return CAL_DEFS.filter((c) => c.cabrillo && c.modes.includes('CW')).map((c) => {
    const tpl = (state ? c.cab?.sent : c.cab?.dxSent ?? c.cab?.sent) ?? '{SERIAL}';
    const ex = tpl.replace(/\{SERIAL\}/g, '{NR}').replace(/\{CALL\}/g, '{MYCALL}').replace(/\{NAME\}/g, '{MYNAME}').replace(/\{GRID\}/g, '{MYGRID}')
      .replace(/\{CQZ\}/g, cqZoneOfState(state) || '{CQZ}');
    return { id: c.cabrillo!, name: c.name, sent: `${c.cab?.noRst ? '' : '5NN '}${ex}`.trim() };
  }).sort((a, b) => a.name.localeCompare(b.name));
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
  { label: 'CQ', text: 'CQ TEST {MYCALL} {MYCALL} CQ' },
  { label: 'Exch', text: '{CALL} {EXCH} {EXCH} {CALL}' },
  { label: 'TU', text: 'TU {MYCALL} TEST' },
  { label: 'AGN', text: 'AGN AGN' },
];
/** A serial number as sent: at least three digits (001). */
export const fmtNr = (n: number) => String(Math.max(1, n)).padStart(3, '0');
/** Worked already in this contest: the same call, band and mode since it started. */
export function contestDupe(qsos: Qso[], c: CwContest, call: string, freqHz: number, mode = 'CW'): Qso | undefined {
  const band = bandOf(freqHz)?.name;
  const u = call.trim().toUpperCase();
  return u ? qsos.find((q) => q.timeOn >= c.since && q.call.toUpperCase() === u && bandOf(q.freqHz)?.name === band && q.mode === mode) : undefined;
}
