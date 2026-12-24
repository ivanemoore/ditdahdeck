// QSL confirmations from LoTW and eQSL: kept on this device as call|band|mode-class|date keys, downloaded since the
// last check. (Moved out of main.ts.)
import { bandOf } from '../bands';
import { parseAdif } from '../log/adif';
import type { Qso } from '../log/qso';
import { confirmKey, eqslInbox, lotwConfirmations } from './uploads';

interface ConfStore { since: string; keys: Set<string> }
const load = (key: string): ConfStore => {
  try { const j = JSON.parse(localStorage.getItem(key) ?? '{}'); return { since: j.since ?? '', keys: new Set<string>(j.keys ?? []) }; } catch { return { since: '', keys: new Set<string>() }; }
};
const EQSL_KEY = 'ditdahdeck.eqslconf.v1';
const LOTW_KEY = 'ditdahdeck.lotwconf.v1';
export const eqslConf = load(EQSL_KEY);
export const lotwConf = load(LOTW_KEY);
/** Read the confirmations again (sync brought in another device's). */
export function reloadConf() {
  for (const [key, store] of [[EQSL_KEY, eqslConf], [LOTW_KEY, lotwConf]] as const) { const f = load(key); store.since = f.since; store.keys = f.keys; }
}
const keep = (key: string, s: ConfStore) => { try { localStorage.setItem(key, JSON.stringify({ since: s.since, keys: [...s.keys] })); } catch { /* full */ } };

export const qsoConfKey = (q: Qso) => confirmKey(q.call, bandOf(q.freqHz)?.name ? `${bandOf(q.freqHz)!.name}m` : '', q.mode, q.timeOn.slice(0, 10));
export const isEqslConfirmed = (q: Qso) => eqslConf.keys.has(qsoConfKey(q));
export const isLotwConfirmed = (q: Qso) => lotwConf.keys.has(qsoConfKey(q));

/** Add confirmations from an ADIF report; returns how many are new. */
function absorb(store: ConfStore, adif: string): number {
  let n = 0;
  for (const r of parseAdif(adif)) {
    const date = r.QSO_DATE;
    if (!r.CALL || !r.BAND || !date) continue;
    const k = confirmKey(r.CALL, r.BAND, r.MODE ?? '', `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`);
    if (!store.keys.has(k)) { store.keys.add(k); n++; }
  }
  store.since = new Date().toISOString().slice(0, 10);
  return n;
}
export async function pullEqsl(c: { user: string; password: string; nickname: string }): Promise<number> {
  const n = absorb(eqslConf, await eqslInbox(c, (eqslConf.since || '19900101').replace(/-/g, '')));
  keep(EQSL_KEY, eqslConf);
  return n;
}
export async function pullLotw(user: string, pass: string): Promise<number> {
  const n = absorb(lotwConf, await lotwConfirmations(user, pass, lotwConf.since || '1990-01-01'));
  keep(LOTW_KEY, lotwConf);
  return n;
}
