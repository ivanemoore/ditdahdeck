import { adifSig } from '../programs';
import { theirActs } from '../refs/newref';
// QSO model, ADIF output and a small local log (kept as a backup on the device).
import { bandOf } from '../bands';
import { idbGet, idbPut } from '../store';
import { checkQsos, setAside, type CheckReport } from '../storecheck';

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
  /** Each of their references with its own program, when they were on several (a spot on PARC and POTA). */
  theirActs?: { sig: string; ref: string }[];
  mySig?: string;
  myRef?: string;       // comma-separated list of all my references (for counting/display)
  myActs?: { sig: string; ref: string }[];  // every program/reference activated (n-fers, POTA+HOTA, ...)
  myCall: string;
  myGrid?: string;
  powerW?: number;
  /** Your rig and antenna for this QSO (ADIF MY_RIG, MY_ANTENNA). */
  myRig?: string;
  myAntenna?: string;
  /** The logbook it's in (log/logbooks.ts); unset = the main logbook. */
  book?: string;
  comment?: string;
  /** Contest exchange: serial number (or exchange) received and sent, and the contest (ADIF SRX/STX, CONTEST_ID). */
  srx?: string;
  stx?: string;
  contestId?: string;
  /** CQ and ITU zones (from a contest exchange; ADIF CQZ, ITUZ). */
  cqz?: number;
  ituz?: number;
  dxcc?: number;        // DXCC entity number, when known (from imports)
  lat?: number;         // their position from the callbook (more exact than the grid)
  lon?: number;
  distKm?: number;      // distance from me, for the logbook (not exported)
  /** When a callbook last answered for this QSO's call after it was logged (log/fillin.ts; not exported). */
  lookedUp?: string;
}

/** The ADIF MODE/SUBMODE pair for a logged QSO (FT4, JS8, JTTY → MFSK; PSK31 → PSK). */
export function adifModeOf(q: Pick<Qso, 'mode' | 'submode'>): { mode: string; submode?: string } {
  if (q.mode === 'FT4' || q.mode === 'JS8' || q.mode === 'JTTY' || q.mode === 'Q65') return { mode: 'MFSK', submode: q.mode };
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
  // Towers on the Air wants MY_SIG=TOTA with its tower, whatever came first in an n-fer.
  const first = acts.find((a) => a.sig === 'Towers') ?? acts[0];
  let out = f('MY_SIG', adifSig(first.sig)) + f('MY_SIG_INFO', first.ref);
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
  // Their references: SIG / SIG_INFO for the program logged, with only its own references, and POTA_REF, SOTA_REF and
  // WWFF_REF for those programs' references (also when they came with another program: PARC and POTA, say).
  const theirFields = (x: Qso) => {
    const acts = theirActs(x);
    if (!acts.length) return '';
    const refsOf = (sig: string) => acts.filter((a) => a.sig === sig).map((a) => a.ref);
    const main = x.theirSig || acts[0].sig;
    const own = refsOf(main);
    let out = f('SIG', adifSig(main)) + f('SIG_INFO', (own.length ? own : acts.map((a) => a.ref)).join(','));
    if (refsOf('POTA').length) out += f('POTA_REF', refsOf('POTA').join(','));
    if (refsOf('SOTA').length) out += f('SOTA_REF', refsOf('SOTA')[0]);
    if (refsOf('WWFF').length) out += f('WWFF_REF', refsOf('WWFF')[0]);
    return out;
  };
  return (
    f('CALL', q.call) + f('QSO_DATE', date) + f('TIME_ON', time) +
    f('FREQ', (q.freqHz / 1e6).toFixed(6)) + f('BAND', band ? `${band.name}m` : '') +
    ((m) => f('MODE', m.mode) + f('SUBMODE', m.submode))(adifModeOf(q)) +
    f('RST_SENT', q.rstSent) + f('RST_RCVD', q.rstRcvd) +
    f('NAME', q.name) + f('QTH', q.qth) + f('STATE', q.state) + f('CNTY', q.county && q.state ? `${q.state},${q.county}` : undefined) +
    f('COUNTRY', q.country) + f('GRIDSQUARE', q.grid) +
    theirFields(q) + myFields(q) +
    f('STATION_CALLSIGN', q.myCall) + f('OPERATOR', q.myCall) + f('MY_GRIDSQUARE', q.myGrid) +
    f('TX_PWR', q.powerW) + f('MY_RIG', q.myRig) + f('MY_ANTENNA', q.myAntenna) + f('SRX_STRING', q.srx) + f('STX_STRING', q.stx) + f('CONTEST_ID', q.contestId) + f('CQZ', q.cqz) + f('ITUZ', q.ituz) + f('COMMENT', q.comment) + '<EOR>'
  );
}

export const adifHeader = (program = 'DitDahDeck', version = '0.2.0') =>
  `DitDahDeck ADIF export\n<ADIF_VER:5>3.1.4 <PROGRAMID:${program.length}>${program} <PROGRAMVERSION:${version.length}>${version} <EOH>\n`;

export const toAdifFile = (qsos: Qso[]) => adifHeader() + qsos.map(toAdifRecord).join('\n') + '\n';

// ---- Storage ----
// The whole log lives in IndexedDB (no size limit to speak of). localStorage keeps the newest 5000 as well, so the
// log is there the instant the app opens; a revision number says which copy is newer if the app was closed
// half-way through a save.
const KEY = 'ditdahdeck.log.v1';
const REV_KEY = 'ditdahdeck.log.rev';
const IDB_KEY = 'log.v1';
const LS_MAX = 5000;
export const logLoadReport: CheckReport = { repaired: 0, dropped: 0, notes: [] };
let rev = Number((() => { try { return localStorage.getItem(REV_KEY); } catch { return 0; } })()) || 0;
let lsBroken = false;

export function loadLog(): Qso[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return []; }
  if (!raw) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch {
    setAside(KEY, raw); lsBroken = true;
    logLoadReport.notes.push('The quick copy of the log couldn\'t be read; it was set aside and the full copy is used.');
    return [];
  }
  const c = checkQsos(parsed);
  if (c.bad.length) { setAside(KEY, JSON.stringify(c.bad)); logLoadReport.dropped += c.bad.length; logLoadReport.notes.push(`${c.bad.length} broken QSO record${c.bad.length === 1 ? ' was' : 's were'} set aside.`); }
  logLoadReport.repaired += c.repaired;
  return c.qsos;
}

/** The full log from IndexedDB, if it has a newer or longer copy than localStorage. Call once at start-up. */
export async function loadFullLog(quick: Qso[]): Promise<Qso[] | null> {
  let stored: { rev: number; qsos: unknown } | undefined;
  try { stored = await idbGet<{ rev: number; qsos: unknown }>(IDB_KEY); } catch { idbReady = true; return null; }
  const result = pickFull(stored, quick);
  idbReady = true;
  // The quick copy was complete: save any change made while loading. Otherwise the caller saves the full log.
  if (!result) { const p = pending ?? (stored ? null : quick.length ? quick : null); if (p) void writeIdb(p); } else pending = null;
  return result;
}
function pickFull(stored: { rev: number; qsos: unknown } | undefined, quick: Qso[]): Qso[] | null {
  if (!stored) return null; // first run with this version: the quick copy is everything
  const c = checkQsos(stored.qsos);
  if (c.bad.length) { logLoadReport.dropped += c.bad.length; logLoadReport.notes.push(`${c.bad.length} broken record${c.bad.length === 1 ? '' : 's'} in the full log ${c.bad.length === 1 ? 'was' : 'were'} left out.`); }
  logLoadReport.repaired += c.repaired;
  const full = c.qsos;
  if (lsBroken || stored.rev >= rev) return full.length !== quick.length || stored.rev > rev ? full : null;
  // localStorage is newer (the app closed before IndexedDB caught up). If it was trimmed, put the older part back.
  if (quick.length < LS_MAX) return null;
  const first = quick[0]?.timeOn ?? '';
  const ids = new Set(quick.map((q) => q.id));
  const older = full.filter((q) => q.timeOn < first && !ids.has(q.id));
  return older.length ? older.concat(quick) : null;
}

let pending: Qso[] | null = null, writing = false;
// Nothing is written to IndexedDB until the full log has been read, so a trimmed quick copy can't replace it.
let idbReady = false;
async function writeIdb(qsos: Qso[]) {
  pending = qsos;
  if (writing || !idbReady) return;
  writing = true;
  try {
    while (pending) { const p = pending; pending = null; await idbPut(IDB_KEY, { rev, qsos: p }); }
  } catch { /* IndexedDB unavailable: localStorage still has the newest */ } finally { writing = false; }
}
const logListeners: (() => void)[] = [];
/** Called after every save of the log (sync uses it to notice changes). */
export function onLogSaved(f: () => void) { logListeners.push(f); }
export function saveLog(qsos: Qso[]) {
  queueMicrotask(() => { for (const f of logListeners) { try { f(); } catch { /* a listener failed */ } } });
  rev++;
  try { localStorage.setItem(REV_KEY, String(rev)); } catch { /* unavailable */ }
  try { localStorage.setItem(KEY, JSON.stringify(qsos.slice(-LS_MAX))); lsBroken = false; }
  catch { try { localStorage.setItem(KEY, JSON.stringify(qsos.slice(-1500))); } catch { /* full */ } }
  void writeIdb(qsos);
}
export const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
