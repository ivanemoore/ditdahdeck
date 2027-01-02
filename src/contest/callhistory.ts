// Call history: what stations sent last time, to fill in the exchange as you type their call (N1MM's call history
// files: a "!!Order!!,Call,Name,State,…" line naming the columns, then one line per call; # starts a comment).
// Also, with no file: what the call sent in an earlier run of the same contest in your own log.
import type { Qso } from '../log/qso';
import { idbGet, idbPut } from '../store';
import type { ExchField } from './rules';
import { splitExch } from './engine';

export type HistRow = Record<string, string>;
let rows = new Map<string, HistRow>();
let meta = { name: '', count: 0 };

export function parseCallHistory(text: string): Map<string, HistRow> {
  const out = new Map<string, HistRow>();
  let cols = ['CALL', 'NAME', 'LOC1', 'EXCH1'];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.toUpperCase().startsWith('!!ORDER!!')) { cols = line.split(',').slice(1).map((c) => c.trim().toUpperCase()); continue; }
    const vals = line.split(',');
    const r: HistRow = {};
    cols.forEach((c, i) => { const v = (vals[i] ?? '').trim(); if (v) r[c] = v.toUpperCase(); });
    if (r.CALL && /^[A-Z0-9/]{3,}$/.test(r.CALL)) out.set(r.CALL, r);
  }
  return out;
}
export async function loadCallHistory() {
  const t = await idbGet<string>('callhistory:text').catch(() => undefined);
  rows = t ? parseCallHistory(t) : new Map();
  meta = { name: (await idbGet<string>('callhistory:name').catch(() => undefined)) ?? '', count: rows.size };
  return meta;
}
export async function saveCallHistory(name: string, text: string) {
  rows = parseCallHistory(text);
  meta = { name, count: rows.size };
  await idbPut('callhistory:text', text); await idbPut('callhistory:name', name);
  return meta;
}
export async function clearCallHistory() { rows = new Map(); meta = { name: '', count: 0 }; await idbPut('callhistory:text', ''); await idbPut('callhistory:name', ''); }
export const callHistoryInfo = () => meta;

/** The columns of a call history row that can fill each kind of field. */
const COLS: Partial<Record<ExchField['kind'], string[]>> = {
  name: ['NAME'], stateprov: ['STATE', 'LOC1', 'SPC'], state: ['STATE', 'LOC1'], qth: ['STATE', 'LOC1', 'SPC', 'QTH', 'EXCH1'],
  nrOrState: ['STATE', 'LOC1'], stateOrZone: ['STATE', 'LOC1', 'CQZONE'], nrOrQth: ['EXCH1', 'STATE', 'LOC1'], section: ['SECT'], sectionOrDx: ['SECT'],
  zone: ['CQZONE'], itu: ['ITUZONE', 'EXCH1'], check: ['CK'], prec: ['PREC'], grid: ['GRIDSQUARE', 'GRID', 'LOC1'], power: ['POWER', 'EXCH1'],
  fdclass: ['FDCLASS', 'EXCH1'], wfdclass: ['WFDCLASS', 'EXCH1'], iota: ['IOTA'], any: ['EXCH1'],
};
/**
 * What to fill in for a call: from the call history file, else from the same contest's earlier QSOs with it (not
 * serial numbers: they change). '' where nothing is known.
 */
export function historyFor(call: string, fields: ExchField[], contestId: string, log: Qso[]): string[] {
  const c = call.trim().toUpperCase();
  const r = rows.get(c);
  const past = !r && contestId ? [...log].reverse().find((q) => q.call.toUpperCase() === c && q.contestId === contestId && q.srx) : undefined;
  const pastVals = past ? splitExch(fields, past.srx) : [];
  return fields.map((f, i) => {
    if (f.kind === 'nr') return '';
    if (r) { for (const col of COLS[f.kind] ?? []) if (r[col]) return r[col]; return ''; }
    return pastVals[i] && !/^\d+$/.test(pastVals[i]) ? pastVals[i] : '';
  });
}
