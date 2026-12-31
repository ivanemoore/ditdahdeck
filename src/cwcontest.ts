// CW contest / run mode: the contest's exchange with a serial number that counts up, contest keys on F1–F8
// (CQ, exchange, TU, my call, his call, QSO B4, AGN?, NR?), and a dupe check against the QSOs made since it started.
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
/** A serial number as sent: at least three digits (001). */
export const fmtNr = (n: number) => String(Math.max(1, n)).padStart(3, '0');
/** Worked already in this contest: the same call, band and mode since it started. */
export function contestDupe(qsos: Qso[], c: CwContest, call: string, freqHz: number, mode = 'CW'): Qso | undefined {
  const band = bandOf(freqHz)?.name;
  const u = call.trim().toUpperCase();
  return u ? qsos.find((q) => q.timeOn >= c.since && q.call.toUpperCase() === u && bandOf(q.freqHz)?.name === band && q.mode === mode) : undefined;
}
