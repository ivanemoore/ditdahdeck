// Cabrillo 3.0 logs for contest entries (what ARRL, CQ, NCJ and most sponsors' log uploaders take). No DOM here.
import { modeClassOf } from './awards';
import type { Qso } from './log/qso';

export type CabCat = 'CW' | 'SSB' | 'RTTY' | 'DIGI' | 'FM' | 'MIXED';
/** QSO-line mode: CW, PH (phone), FM, RY (RTTY), DG (other digital, FT8/FT4/PSK…). */
export const cabMode = (m: string): 'CW' | 'PH' | 'RY' | 'DG' | 'FM' =>
  (m === 'CW' ? 'CW' : m === 'RTTY' ? 'RY' : m === 'FM' ? 'FM' : modeClassOf(m) === 'PHONE' ? 'PH' : 'DG');

export interface CabrilloOpts {
  call: string;
  contest: string;              // CONTEST: name (e.g. ARRL-RTTY)
  /** Sent exchange after the report, with {SERIAL} for a serial number (001, 002…), e.g. "AZ" or "{SERIAL}". */
  sentExch: string;
  /** Leave the report out of the exchange (contests without RST: Sweepstakes, NAQP, grid contests). */
  noRst?: boolean;
  /** Keep FT8/FT4 dB reports (-10, +03) as logged instead of 599 (contests whose exchange is the dB report). */
  dbRst?: boolean;
  /** The exchange is a grid: use the QSO's grid for what they sent when the exchange field is empty. */
  rcvdGrid?: boolean;
  /** The contest's own QSO-line mode codes, by logged mode (PRO DIGI: PSK63 → PK, FT4 → FT4); others use cabMode. */
  qsoModes?: Record<string, string>;
  location?: string;            // LOCATION: ARRL section, state or DX
  operator: 'SINGLE-OP' | 'MULTI-OP' | 'CHECKLOG';
  assisted: 'NON-ASSISTED' | 'ASSISTED';
  power: 'HIGH' | 'LOW' | 'QRP';
  mode: CabCat;
  station: 'FIXED' | 'MOBILE' | 'PORTABLE' | 'ROVER' | 'EXPEDITION' | 'HQ' | 'SCHOOL';
  transmitter?: 'ONE' | 'TWO' | 'LIMITED' | 'UNLIMITED';
  band?: string;                // CATEGORY-BAND, default ALL
  operators?: string;
  name?: string;
  address?: string;
  email?: string;
  club?: string;
  grid?: string;
  soapbox?: string;
  version: string;
}

/** The report as logged, or 599/59 when the log has a dB report (FT8 outside contest mode) or nothing.
 *  With `db`, a dB report is kept as is (e.g. -10, +03), for contests whose exchange is the dB report. */
export function cabRst(r: string | undefined, mode: string, db = false): string {
  const v = (r ?? '').trim();
  if (/^\d{2,3}$/.test(v)) return v;
  if (db && /^[+-]?\d{1,2}$/.test(v)) { const n = parseInt(v, 10); return `${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`; }
  return cabMode(mode) === 'PH' || cabMode(mode) === 'FM' ? '59' : '599';
}
/** What they sent after the report: their serial, state/province, or whatever's in the notes. */
export const rcvdExch = (q: Qso, grid = false) => (q.srx?.trim() || (grid ? q.grid?.trim().slice(0, 4) : '') || q.state?.trim() || q.comment?.trim() || '').toUpperCase();

/** Best Cabrillo mode category for a set of QSOs. */
export function cabCategory(list: Qso[]): CabCat {
  const m = new Set(list.map((q) => cabMode(q.mode)));
  if (m.size === 1) return ({ CW: 'CW', PH: 'SSB', FM: 'FM', RY: 'RTTY', DG: 'DIGI' } as const)[[...m][0]];
  if ([...m].every((x) => x === 'RY' || x === 'DG')) return 'MIXED';
  return 'MIXED';
}

export function cabrillo(list: Qso[], o: CabrilloOpts): string {
  const pad = (s: string, n: number) => s.padEnd(n);
  const sorted = [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn));
  const h = (k: string, v?: string) => (v?.trim() ? [`${k}: ${v.trim()}`] : []);
  const lines = [
    'START-OF-LOG: 3.0', `CONTEST: ${o.contest}`, `CALLSIGN: ${o.call.toUpperCase()}`, ...h('LOCATION', o.location?.toUpperCase()),
    `CATEGORY-OPERATOR: ${o.operator}`, `CATEGORY-ASSISTED: ${o.assisted}`, `CATEGORY-BAND: ${o.band || 'ALL'}`, `CATEGORY-MODE: ${o.mode}`,
    `CATEGORY-POWER: ${o.power}`, `CATEGORY-STATION: ${o.station}`, `CATEGORY-TRANSMITTER: ${o.transmitter ?? 'ONE'}`,
    ...h('GRID-LOCATOR', o.grid?.slice(0, 4).toUpperCase()), ...h('CLUB', o.club), ...h('NAME', o.name),
    ...(o.address ?? '').split('\n').filter((x) => x.trim()).slice(0, 6).map((x) => `ADDRESS: ${x.trim()}`),
    ...h('EMAIL', o.email), `OPERATORS: ${(o.operators || o.call).toUpperCase()}`, `CREATED-BY: DitDahDeck ${o.version}`,
    ...(o.soapbox ?? '').split('\n').filter((x) => x.trim()).map((x) => `SOAPBOX: ${x.trim()}`),
  ];
  sorted.forEach((q, i) => {
    const khz = String(Math.round(q.freqHz / 1000));
    const t = q.timeOn;
    const serial = String(i + 1).padStart(3, '0');
    const sent = [o.noRst ? '' : cabRst(q.rstSent, q.mode, o.dbRst), (q.stx && /\{SERIAL\}/.test(o.sentExch) ? o.sentExch.replace(/\{SERIAL\}/g, q.stx) : o.sentExch.replace(/\{SERIAL\}/g, serial)).toUpperCase()].filter(Boolean).join(' ');
    const rcvd = [o.noRst ? '' : cabRst(q.rstRcvd, q.mode, o.dbRst), rcvdExch(q, o.rcvdGrid)].filter(Boolean).join(' ');
    lines.push(`QSO: ${pad(khz, 5)} ${o.qsoModes?.[(q.mode ?? '').toUpperCase()] ?? o.qsoModes?.[(q.submode ?? '').toUpperCase()] ?? cabMode(q.mode)} ${t.slice(0, 10)} ${t.slice(11, 13)}${t.slice(14, 16)} ${pad(o.call.toUpperCase(), 13)} ${pad(sent, 10)} ${pad(q.call.toUpperCase(), 13)} ${rcvd}`.trimEnd());
  });
  lines.push('END-OF-LOG:');
  return lines.join('\r\n') + '\r\n';
}

/** QSOs whose exchange looks incomplete (nothing received after the report), so the user can fix them before sending. */
export const missingExch = (list: Qso[], grid = false) => list.filter((q) => !rcvdExch(q, grid));
