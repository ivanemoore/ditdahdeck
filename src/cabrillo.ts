// Cabrillo 3.0 logs for contest entries. Kept for contest logging (the calendar replaced the old Contests page).
import { modeClassOf } from './awards';
import type { Qso } from './log/qso';

export type CMode = 'CW' | 'PH' | 'RY' | 'DG' | 'MIXED';
const cabMode = (m: string): 'CW' | 'PH' | 'RY' | 'DG' | 'FM' => (m === 'CW' ? 'CW' : m === 'RTTY' ? 'RY' : m === 'FM' ? 'FM' : modeClassOf(m) === 'PHONE' ? 'PH' : 'DG');
export interface CabrilloOpts { call: string; contest: string; sentExch: string; power: 'HIGH' | 'LOW' | 'QRP'; operator: string; grid?: string; name?: string; version: string; mode: CMode }
/** Cabrillo 3.0 log. The received exchange is the QSO's report plus its notes (or their state). */
export function cabrillo(list: Qso[], o: CabrilloOpts): string {
  const pad = (s: string, n: number) => s.padEnd(n);
  const lines = [
    'START-OF-LOG: 3.0', `CONTEST: ${o.contest}`, `CALLSIGN: ${o.call}`, 'CATEGORY-OPERATOR: SINGLE-OP', 'CATEGORY-ASSISTED: NON-ASSISTED',
    'CATEGORY-BAND: ALL', `CATEGORY-MODE: ${o.mode === 'MIXED' ? 'MIXED' : o.mode === 'PH' ? 'SSB' : o.mode === 'RY' ? 'RTTY' : o.mode === 'DG' ? 'DIGI' : 'CW'}`,
    `CATEGORY-POWER: ${o.power}`, 'CATEGORY-STATION: FIXED', 'CATEGORY-TRANSMITTER: ONE', `CLAIMED-SCORE: ${list.length}`,
    ...(o.grid ? [`GRID-LOCATOR: ${o.grid.slice(0, 4).toUpperCase()}`] : []), ...(o.name ? [`NAME: ${o.name}`] : []),
    `OPERATORS: ${o.operator || o.call}`, `CREATED-BY: DitDahDeck ${o.version}`,
  ];
  for (const q of list) {
    const khz = Math.round(q.freqHz / 1000);
    const t = q.timeOn;
    const rcvd = [q.rstRcvd, q.comment?.trim() || q.state || ''].filter(Boolean).join(' ');
    lines.push(`QSO: ${pad(String(khz), 5)} ${cabMode(q.mode)} ${t.slice(0, 10)} ${t.slice(11, 13)}${t.slice(14, 16)} ${pad(o.call, 13)} ${pad(o.sentExch.replace(/\{RST\}/g, q.rstSent), 14)} ${pad(q.call, 13)} ${rcvd}`.trimEnd());
  }
  lines.push('END-OF-LOG:');
  return lines.join('\r\n') + '\r\n';
}
