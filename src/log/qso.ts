// QSO model, ADIF output and a small local log (kept as a backup on the device).
import { bandOf } from '../bands';

export interface Qso {
  id: string;
  timeOn: string;       // ISO UTC
  call: string;
  freqHz: number;
  mode: string;         // ADIF mode: SSB, CW, FT8, AM, FM, RTTY
  submode?: string;     // e.g. USB/LSB
  rstSent: string;
  rstRcvd: string;
  name?: string;
  state?: string;
  qth?: string;
  country?: string;
  county?: string;
  grid?: string;
  theirSig?: string;    // POTA, SOTA, WWFF, ...
  theirRef?: string;    // e.g. US-1234 (comma separated for n-fers)
  mySig?: string;
  myRef?: string;       // comma-separated list of all my references (for counting/display)
  myActs?: { sig: string; ref: string }[];  // every program/reference activated (n-fers, POTA+HOTA, ...)
  myCall: string;
  myGrid?: string;
  powerW?: number;
  comment?: string;
  dxcc?: number;        // DXCC entity number, when known (from imports)
  lat?: number;         // their position from the callbook (more exact than the grid)
  lon?: number;
  distKm?: number;      // distance from me, for the logbook (not exported)
}

/** The ADIF MODE/SUBMODE pair for a logged QSO (FT4, JS8, JTTY → MFSK; PSK31 → PSK). */
export function adifModeOf(q: Pick<Qso, 'mode' | 'submode'>): { mode: string; submode?: string } {
  if (q.mode === 'FT4' || q.mode === 'JS8' || q.mode === 'JTTY') return { mode: 'MFSK', submode: q.mode };
  if (q.mode === 'PSK31' || q.mode === 'PSK63' || q.mode === 'PSK125') return { mode: 'PSK', submode: q.mode };
  if (q.mode.startsWith('OLIVIA')) return { mode: 'OLIVIA', submode: q.mode.includes(' ') ? q.mode : q.submode };
  return { mode: q.mode, submode: q.submode };
}

/** Rig mode → ADIF MODE/SUBMODE. */
export function adifMode(rigMode: string): { mode: string; submode?: string } {
  switch (rigMode) {
    case 'USB': return { mode: 'SSB', submode: 'USB' };
    case 'LSB': return { mode: 'SSB', submode: 'LSB' };
    case 'CW': case 'CW-R': return { mode: 'CW' };
    case 'AM': return { mode: 'AM' };
    case 'FM': return { mode: 'FM' };
    case 'RTTY': case 'RTTY-R': return { mode: 'RTTY' };
    case 'DATA-U': case 'DATA-L': return { mode: 'FT8' };
    default: return { mode: rigMode };
  }
}

export const defaultRst = (mode: string) => (mode === 'CW' || mode === 'RTTY' || mode.startsWith('PSK') || mode.startsWith('OLIVIA') || mode === 'HELL' ? '599' : mode === 'FT8' || mode === 'FT4' ? '-10' : '59');

const f = (tag: string, v: string | number | undefined | null) => {
  if (v === undefined || v === null || v === '') return '';
  const s = String(v);
  return `<${tag}:${new TextEncoder().encode(s).length}>${s} `;
};

/** MY_ fields. POTA allows a comma-separated MY_POTA_REF for n-fers; MY_SIG/MY_SIG_INFO carry the first entry. */
function myFields(q: Qso): string {
  const acts = q.myActs?.length ? q.myActs : q.mySig && q.myRef ? [{ sig: q.mySig, ref: q.myRef }] : [];
  if (!acts.length) return '';
  const of = (sig: string) => acts.filter((a) => a.sig === sig).map((a) => a.ref);
  let out = f('MY_SIG', acts[0].sig) + f('MY_SIG_INFO', acts[0].ref);
  if (of('POTA').length) out += f('MY_POTA_REF', of('POTA').join(','));
  if (of('SOTA').length) out += f('MY_SOTA_REF', of('SOTA')[0]);
  if (of('WWFF').length) out += f('MY_WWFF_REF', of('WWFF')[0]);
  return out;
}

export function toAdifRecord(q: Qso): string {
  const t = new Date(q.timeOn);
  const date = t.toISOString().slice(0, 10).replace(/-/g, '');
  const time = t.toISOString().slice(11, 19).replace(/:/g, '');
  const band = bandOf(q.freqHz);
  const sigField = (sig?: string, ref?: string, my = false) => {
    if (!sig || !ref) return '';
    const p = my ? 'MY_' : '';
    let out = f(`${p}SIG`, sig) + f(`${p}SIG_INFO`, ref);
    if (sig === 'POTA') out += f(`${p}POTA_REF`, ref);
    if (sig === 'SOTA') out += f(my ? 'MY_SOTA_REF' : 'SOTA_REF', ref);
    if (sig === 'WWFF') out += f(my ? 'MY_WWFF_REF' : 'WWFF_REF', ref);
    return out;
  };
  return (
    f('CALL', q.call) + f('QSO_DATE', date) + f('TIME_ON', time) +
    f('FREQ', (q.freqHz / 1e6).toFixed(6)) + f('BAND', band ? `${band.name}m` : '') +
    ((m) => f('MODE', m.mode) + f('SUBMODE', m.submode))(adifModeOf(q)) +
    f('RST_SENT', q.rstSent) + f('RST_RCVD', q.rstRcvd) +
    f('NAME', q.name) + f('QTH', q.qth) + f('STATE', q.state) + f('CNTY', q.county && q.state ? `${q.state},${q.county}` : undefined) +
    f('COUNTRY', q.country) + f('GRIDSQUARE', q.grid) +
    sigField(q.theirSig, q.theirRef) + myFields(q) +
    f('STATION_CALLSIGN', q.myCall) + f('OPERATOR', q.myCall) + f('MY_GRIDSQUARE', q.myGrid) +
    f('TX_PWR', q.powerW) + f('COMMENT', q.comment) + '<EOR>'
  );
}

export const adifHeader = (program = 'DitDahDeck', version = '0.2.0') =>
  `DitDahDeck ADIF export\n<ADIF_VER:5>3.1.4 <PROGRAMID:${program.length}>${program} <PROGRAMVERSION:${version.length}>${version} <EOH>\n`;

export const toAdifFile = (qsos: Qso[]) => adifHeader() + qsos.map(toAdifRecord).join('\n') + '\n';

// ---- Local storage backup ----
const KEY = 'rigdeck.log.v1';
export function loadLog(): Qso[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}
export function saveLog(qsos: Qso[]) {
  try { localStorage.setItem(KEY, JSON.stringify(qsos.slice(-5000))); } catch { /* full or unavailable */ }
}
export const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
