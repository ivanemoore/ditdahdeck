// PARC Community (parc-community.com, Protected Area Radio Community): self-spots, QRT and activation log uploads.
// API: https://parc-community.com/developers. Keys ("parc_…") are personal: PARC issues one per operator, and it must
// never be built into the app or put in the repository. So the only key used is the one the user types in Settings
// (stored on this device). Log uploads also need the operator's one-time consent on PARC's authorization page.
// Reading PARC spots needs no key here: Spothole already carries them.
import { httpPostJson, httpRequest } from '../platform';
import { adifHeader, toAdifRecord, type Qso } from '../log/qso';
import { forRef, type ActGroup } from '../actfiles';
import { multipart } from './tiles';

export const PARC_API = 'https://parc-community.com/api/public-api/v1';
/**
 * PARC's API (spotting and log upload with a personal key) is switched off for now: the key's box is hidden in
 * Settings, spots for PARC go the usual way (Spothole or a DX cluster) and PARC logs are uploaded on PARC's own site.
 * Waiting on PARC (F5PYI) before other operators use it through DitDahDeck. A key typed in earlier is kept, unused.
 * Set to true to turn it back on.
 */
export const PARC_API_ENABLED = false;
/** The key to use: the user's own, typed in Settings ('' while the API is switched off). */
export const parcKey = (userKey?: string) => (PARC_API_ENABLED ? (userKey ?? '').trim() : '');
export const parcReady = (userKey?: string) => !!parcKey(userKey);

/** PARC park references look like FR-ARA-0001 (country-region-number). PARC also takes POTA and WWFF refs. */
export const PARC_REF = /^[A-Z]{2}-[A-Z]{2,3}-\d{4}$/i;

export interface ParcResult { ok: boolean; message: string; network?: boolean }

const errorOf = (status: number, text: string, upload = false): string => {
  let msg = '';
  try { const j = JSON.parse(text) as { detail?: unknown; error?: string; message?: string }; msg = typeof j.detail === 'string' ? j.detail : j.error ?? j.message ?? (j.detail ? JSON.stringify(j.detail) : ''); } catch { msg = text.slice(0, 160); }
  msg = msg.trim().replace(/\.+$/, '');
  if (status === 401) return `PARC refused the API key${msg ? `: ${msg}` : ''}`;
  if (status === 403) return `PARC said no${msg ? `: ${msg}` : ''}${upload ? '. Log uploads need your one-time consent on PARC\'s authorization page for your key, and the log\'s callsign must be your PARC account\'s' : ''}`;
  if (status === 429) return 'PARC says too many requests; try again in a few minutes';
  return `PARC: HTTP ${status}${msg ? ` ${msg}` : ''}`;
};
const mode = (m: string) => { const u = m.toUpperCase(); return u === 'USB' || u === 'LSB' ? 'SSB' : u.startsWith('CW') ? 'CW' : u; };

/** Self-spot one PARC reference (QRV or QSY). A comment with "QRT" ends the activation instead. */
export async function parcSelfSpot(key: string, call: string, ref: string, freqHz: number, m: string, comment: string): Promise<ParcResult> {
  const H = { 'X-API-Key': key };
  try {
    if (/\bQRT\b/i.test(comment)) {
      const r = await httpRequest('POST', `${PARC_API}/spots/qrt?activator_callsign=${encodeURIComponent(call.toUpperCase())}`, { ...H, Accept: 'application/json' });
      return r.status >= 200 && r.status < 300 ? { ok: true, message: 'QRT sent' } : { ok: false, message: errorOf(r.status, r.text) };
    }
    const r = await httpPostJson(`${PARC_API}/spots`, {
      activator_callsign: call.toUpperCase(), park_reference: ref.toUpperCase(), frequency: String(Math.round(freqHz / 100) / 10),
      mode: mode(m), comments: comment.slice(0, 200),
    }, H);
    return r.status >= 200 && r.status < 300 ? { ok: true, message: 'Spotted' } : { ok: false, message: errorOf(r.status, r.text) };
  } catch (e) { return { ok: false, message: (e as Error).message, network: true }; }
}

/** The ADIF for one PARC activation: that park's QSOs, with MY_SIG PARC and the park as MY_SIG_INFO. */
export function parcAdif(g: ActGroup, myCall: string, version: string): string {
  const rec = (q: Qso) => toAdifRecord({ ...forRef(q, 'PARC', g.ref), myCall: q.myCall || myCall });
  return adifHeader('DitDahDeck', version) + g.qsos.map(rec).join('\n') + '\n';
}

/** Upload one activation's ADIF log. */
export async function uploadParcLog(key: string, g: ActGroup, myCall: string, version: string): Promise<ParcResult> {
  const call = (myCall || g.qsos[0]?.myCall || '').toUpperCase();
  const name = `${call}@${g.ref}-${g.date.replace(/-/g, '')}.adi`;
  const m = multipart({ activator_callsign: call, park_reference: g.ref.toUpperCase() }, { field: 'file', name, text: parcAdif(g, myCall, version) });
  try {
    const r = await httpRequest('POST', `${PARC_API}/logs/upload`, { 'X-API-Key': key, 'Content-Type': m.type, Accept: 'application/json' }, m.body);
    if (r.status >= 200 && r.status < 300) {
      let extra = '';
      try { const j = JSON.parse(r.text) as { message?: string; qso_count?: number; qsos?: number }; extra = j.message ?? (j.qso_count ?? j.qsos ? `${j.qso_count ?? j.qsos} QSOs` : ''); } catch { /* not JSON */ }
      return { ok: true, message: `Uploaded to PARC${extra ? `: ${extra}` : ''}` };
    }
    return { ok: false, message: errorOf(r.status, r.text, true) };
  } catch (e) { return { ok: false, message: (e as Error).message, network: true }; }
}
