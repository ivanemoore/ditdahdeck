// Online logbooks: QRZ Logbook (API key) and Club Log (real-time API). Both need the desktop/Android app,
// because neither service allows uploads from a web page.
import { theirActs } from '../refs/newref';
import { httpRequest } from '../platform';
import { adifHeader, adifModeOf, toAdifRecord, type Qso } from '../log/qso';
import { bandOf } from '../bands';
import { parseAdif } from '../log/adif';
const parseAdifRecord = (rec: string): Record<string, string> => (parseAdif(`<EOH>\n${rec}`)[0] ?? {}) as Record<string, string>;

export interface UploadSettings {
  qrzKey: string; qrzAuto: boolean;
  clublogEmail: string; clublogPassword: string; clublogCall: string; clublogApi: string; clublogAuto: boolean;
  wrlKey: string; wrlAuto: boolean; wrlLogbook: string; wrlLogbookName: string;
  eqslUser: string; eqslPassword: string; eqslNickname: string; eqslAuto: boolean;
  lotwCall: string; lotwKeyPassword: string;
  lotwLocation: string; lotwTqslPath: string; lotwAuto: boolean; lotwUser: string; lotwPassword: string;
  /** Tiles on the Air API key (tilesontheair.com → Profile) and the tile activations already sent (key → points). */
  tilesKey?: string; tilesSent?: Record<string, number | null>;
  /** PARC activation logs already uploaded (activation key → when). */
  parcSent?: Record<string, number>;
  /** Hold new QSOs for review: nothing goes to the online logbooks until you upload. */
  hold?: boolean;
  /** HamQTH logbook (the HamQTH login or API key from Callsign lookups); the log's callsign if not the login's. */
  hamqthLog?: boolean; hamqthAuto?: boolean; hamqthCall?: string;
  /** Wavelog / Cloudlog: the site's address, a read+write API key and the station location (station profile id). */
  wavelogUrl?: string; wavelogKey?: string; wavelogStation?: string; wavelogStationName?: string; wavelogAuto?: boolean;
  /** Ham365 (= HRDLOG.net): the callsign and the upload code HRDLOG emails you. */
  ham365Call?: string; ham365Code?: string; ham365Auto?: boolean;
  /** Download confirmations by itself once a day (each on unless turned off); on the phone, also over mobile data. */
  confAuto?: { lotw?: boolean; eqsl?: boolean; mobile?: boolean };
}
export const defaultUploads = (): UploadSettings => ({
  qrzKey: '', qrzAuto: false, clublogEmail: '', clublogPassword: '', clublogCall: '', clublogApi: '', clublogAuto: false,
  wrlKey: '', wrlAuto: false, wrlLogbook: '', wrlLogbookName: '', eqslUser: '', eqslPassword: '', eqslNickname: '', eqslAuto: false,
  lotwCall: '', lotwKeyPassword: '', lotwLocation: '', lotwTqslPath: '', lotwAuto: false, lotwUser: '', lotwPassword: '',
});

export interface UploadResult { ok: boolean; dupe?: boolean; message: string }
const form = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };

/** QRZ Logbook: https://logbook.qrz.com/api with KEY / ACTION=INSERT / ADIF. Reply is form-encoded: RESULT=OK|FAIL&REASON=… */
export async function qrzInsert(key: string, q: Qso): Promise<UploadResult> {
  const r = await httpRequest('POST', 'https://logbook.qrz.com/api', FORM, form({ KEY: key, ACTION: 'INSERT', ADIF: toAdifRecord(q) }));
  const p = new URLSearchParams(r.text.trim());
  const result = p.get('RESULT') ?? '';
  const reason = p.get('REASON') ?? r.text.slice(0, 120);
  if (result === 'OK' || result === 'REPLACE') return { ok: true, message: `Uploaded (log id ${p.get('LOGID') ?? '?'})` };
  if (/duplicate/i.test(reason)) return { ok: true, dupe: true, message: 'Already in QRZ Logbook' };
  return { ok: false, message: r.status !== 200 ? `HTTP ${r.status}` : reason || 'Upload failed' };
}

/** Club Log real-time upload: https://clublog.org/realtime.php (email, password, callsign, api, adif). */
export async function clublogInsert(s: UploadSettings, q: Qso): Promise<UploadResult> {
  const r = await httpRequest('POST', 'https://clublog.org/realtime.php', FORM,
    form({ email: s.clublogEmail, password: s.clublogPassword, callsign: s.clublogCall || q.myCall, api: s.clublogApi, adif: adifHeader() + toAdifRecord(q) }));
  if (r.status === 200) return /dupe/i.test(r.text) ? { ok: true, dupe: true, message: 'Already in Club Log' } : { ok: true, message: 'Uploaded' };
  return { ok: false, message: `HTTP ${r.status}: ${r.text.slice(0, 120)}` };
}

// ---------------- HamQTH logbook (API v2: POST /api/v2/log/qso, JSON with lower-case ADIF field names) ----------------
/** A QSO as HamQTH's lower-case ADIF fields (the same fields as our ADIF record). */
export function hamqthQso(q: Qso, logCall = ''): Record<string, string> {
  const rec = parseAdifRecord(toAdifRecord(q));
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) if (v) o[k.toLowerCase()] = v;
  if (o.mode === 'SSB') delete o.submode; // HamQTH keeps USB/LSB as SSB
  if (logCall) o.callsign = logCall.toUpperCase();
  return o;
}
export async function hamqthInsert(bearer: string, q: Qso, logCall = ''): Promise<UploadResult & { auth?: boolean }> {
  const r = await httpRequest('POST', 'https://www.hamqth.com/api/v2/log/qso', { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${bearer}` },
    JSON.stringify({ qso: hamqthQso(q, logCall) }));
  if (r.status === 201 || r.status === 200) return { ok: true, message: 'Uploaded to HamQTH' };
  if (r.status === 409) return { ok: true, dupe: true, message: 'Already in HamQTH' };
  let why = r.text.slice(0, 160);
  try { const j = JSON.parse(r.text); why = j.error?.message ?? j.message ?? j.error ?? why; } catch { /* not JSON */ }
  if (r.status === 401) return { ok: false, auth: true, message: 'HamQTH refused the login or API key' };
  if (r.status === 403) return { ok: false, message: `HamQTH: you don't manage the log of ${logCall || 'that callsign'}` };
  return { ok: false, message: `HamQTH ${r.status}: ${why}` };
}

// ---------------- Wavelog / Cloudlog (api/qso with the ADIF record) ----------------
/** The site's address as typed (with or without index.php, a trailing slash) → its API base. */
export function wavelogBase(url: string): string {
  let u = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  u = u.replace(/\/index\.php$/i, '').replace(/\/api$/i, '');
  return `${u}/index.php/api`;
}
export async function wavelogInsert(s: UploadSettings, q: Qso): Promise<UploadResult> {
  if (!/^https:/i.test(wavelogBase(s.wavelogUrl ?? ''))) return { ok: false, message: 'Wavelog: use an https:// address' };
  const r = await httpRequest('POST', `${wavelogBase(s.wavelogUrl ?? '')}/qso`, { 'Content-Type': 'application/json', Accept: 'application/json' },
    JSON.stringify({ key: s.wavelogKey, station_profile_id: s.wavelogStation, type: 'adif', string: toAdifRecord(q) }));
  let j: Record<string, any> = {};
  try { j = JSON.parse(r.text); } catch { /* not JSON */ }
  const why = String(j.reason ?? j.message ?? (Array.isArray(j.messages) ? j.messages.join(' ') : '') ?? '') || r.text.slice(0, 160);
  if ((r.status === 200 || r.status === 201) && j.status !== 'failed' && j.status !== 'abort') return { ok: true, message: 'Uploaded to Wavelog' };
  if (/dupe|duplicate/i.test(why)) return { ok: true, dupe: true, message: 'Already in Wavelog' };
  if (r.status === 401 || /missing api key|invalid api key|key.*(invalid|wrong)/i.test(why)) return { ok: false, message: 'Wavelog refused the API key (it needs read+write)' };
  return { ok: false, message: `Wavelog ${r.status}: ${why}` };
}
/** The account's station locations (api/station_info/<key>). */
export async function wavelogStations(url: string, key: string): Promise<{ id: string; name: string; call: string; active: boolean }[]> {
  const r = await httpRequest('GET', `${wavelogBase(url)}/station_info/${encodeURIComponent(key)}`, { Accept: 'application/json' });
  if (r.status !== 200) throw new Error(r.status === 401 ? 'Wavelog refused the API key' : `Wavelog HTTP ${r.status}`);
  const list = JSON.parse(r.text) as Record<string, any>[];
  if (!Array.isArray(list)) throw new Error('Wavelog sent an unexpected reply');
  return list.map((x) => ({ id: String(x.station_id), name: String(x.station_profile_name ?? `Station ${x.station_id}`), call: String(x.station_callsign ?? ''), active: String(x.station_active) === '1' }));
}

// ---------------- Ham365 / HRDLOG.net (one database; robot.hrdlog.net/newentry.aspx with the upload code) ----------------
export async function ham365Insert(s: UploadSettings, q: Qso): Promise<UploadResult> {
  const r = await httpRequest('POST', 'https://robot.hrdlog.net/newentry.aspx', FORM,
    form({ Callsign: (s.ham365Call || q.myCall).toUpperCase(), Code: s.ham365Code ?? '', App: 'DitDahDeck', ADIFData: toAdifRecord(q) }));
  const t = r.text;
  if (/<insert>\s*1\s*<\/insert>/i.test(t)) return { ok: true, message: 'Uploaded to Ham365' };
  const err = t.match(/<error>([\s\S]*?)<\/error>/i)?.[1]?.trim() ?? (r.status !== 200 ? `HTTP ${r.status}` : t.replace(/<[^>]+>/g, ' ').trim().slice(0, 160));
  // No error, nothing inserted: HRDLOG already has this QSO (it answers <insert>0</insert>…; Wavelog reads it the same way).
  if (!/<error>/i.test(t) && /<insert>\s*0\s*<\/insert>/i.test(t)) return { ok: true, dupe: true, message: 'Already in Ham365' };
  if (/already|duplicate|dupe/i.test(err)) return { ok: true, dupe: true, message: 'Already in Ham365' };
  if (/code|password|unknown user|not registered|invalid/i.test(err)) return { ok: false, message: `Ham365 refused the callsign or upload code (${err})` };
  return { ok: false, message: `Ham365: ${err || 'upload failed'}` };
}

// ---------------- World Radio League (api.worldradioleague.com/v1) ----------------
// Key in "X-API-Key". One contact per POST /v1/contacts; unknown fields are rejected, so only documented ones are sent.
const WRL = 'https://api.worldradioleague.com/v1';
const WRL_TYPES = new Set(['POTA', 'SOTA', 'IOTA', 'WWFF']);
const wrlActs = (list: { sig?: string; ref: string }[]) => list
  .filter((a) => a.ref && a.sig && WRL_TYPES.has(a.sig)) // other programmes' refs would be rejected as unknown
  .slice(0, 7).map((a, i) => ({ ref: a.ref, type: a.sig, ...(i === 0 ? { isPrimary: true } : {}) }));
const splitRefs = (sig: string | undefined, refs: string | undefined) => (refs ?? '').split(',').map((r) => r.trim()).filter(Boolean).map((ref) => ({ sig, ref }));
const GRID_RE = /^[A-Ra-r]{2}(?:[0-9]{2}(?:[A-Xa-x]{2}(?:[0-9]{2})?)?)?$/;
const cut = (v: string | undefined, n: number) => (v ? v.slice(0, n) : undefined);

/** One QSO as a WRL "POST /v1/contacts" body. */
export function wrlContact(q: Qso, logbookId = ''): Record<string, unknown> {
  const m = adifModeOf(q);
  const mode = ['SSB', 'CW', 'AM', 'FM'].includes(q.mode) ? q.mode : m.submode || q.mode;
  const b = bandOf(q.freqHz);
  const body: Record<string, unknown> = {
    programId: 'DitDahDeck', call: q.call.toUpperCase(),
    timestamp: new Date(q.timeOn).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    freq: Math.round(q.freqHz) / 1e6, band: b ? `${b.name}m` : undefined, mode,
  };
  const opt: Record<string, unknown> = {
    logbookId: logbookId || undefined, stationCallsign: q.myCall || undefined,
    myGridsquare: q.myGrid && GRID_RE.test(q.myGrid) ? q.myGrid : undefined,
    gridsquare: q.grid && GRID_RE.test(q.grid) ? q.grid : undefined,
    name: cut(q.name, 255), qth: cut(q.qth, 100), state: cut(q.state, 50),
    rstSent: cut(q.rstSent, 10), rstRcvd: cut(q.rstRcvd, 10),
    txPwr: q.powerW ? String(Math.round(q.powerW * 10) / 10) : undefined, notes: cut(q.comment, 2000),
  };
  for (const [k, v] of Object.entries(opt)) if (v !== undefined && v !== '') body[k] = v;
  if (body.band === undefined) delete body.band;
  const mine = wrlActs(q.myActs?.length ? q.myActs : splitRefs(q.mySig, q.myRef));
  // Each of their references with its own program (Jan 2027: a POTA + PARC hunter's PARC ref went as POTA and was refused).
  const theirs = wrlActs(theirActs(q));
  if (mine.length) body.myActivities = mine;
  if (theirs.length) body.theirActivities = theirs;
  return body;
}

const wrlHeaders = (key: string) => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'X-API-Key': key });
function wrlError(status: number, text: string): { code: string; message: string } {
  let j: Record<string, any> = {};
  try { j = JSON.parse(text); } catch { /* not JSON */ }
  const e = j.error ?? {};
  return { code: String(e.code ?? ''), message: String(e.message ?? text.slice(0, 160)) + (e.field ? ` (${e.field})` : '') + (e.hint ? ` — ${e.hint}` : '') };
}

export async function wrlInsert(s: UploadSettings, q: Qso): Promise<UploadResult> {
  const body = wrlContact(q, s.wrlLogbook);
  const dropped: string[] = [];
  let r = await httpRequest('POST', `${WRL}/contacts`, wrlHeaders(s.wrlKey), JSON.stringify(body));
  // A reference WRL doesn't know (422, field theirActivities[n].ref): send the contact without it rather than retry
  // the same refusal every 10 minutes for ever (at most 3 such references).
  for (let i = 0; i < 3 && r.status === 422; i++) {
    const m = /^\s*\(?(myActivities|theirActivities)\[(\d+)\]/.exec(wrlError(r.status, r.text).message.match(/\(((?:my|their)Activities\[\d+\][^)]*)\)/)?.[1] ?? '');
    const list = m ? (body[m[1]] as { ref: string }[] | undefined) : undefined;
    if (!m || !list?.[+m[2]]) break;
    dropped.push(list[+m[2]].ref);
    const rest = list.filter((_, k) => k !== +m[2]).map((a, k) => ({ ...a, isPrimary: k === 0 ? true : undefined }));
    if (rest.length) body[m[1]] = rest; else delete body[m[1]];
    r = await httpRequest('POST', `${WRL}/contacts`, wrlHeaders(s.wrlKey), JSON.stringify(body));
  }
  const without = dropped.length ? ` without ${dropped.join(', ')} (World Radio League doesn't know ${dropped.length === 1 ? 'it' : 'them'})` : '';
  if (r.status === 201 || r.status === 200) return { ok: true, message: `Uploaded to World Radio League${without}` };
  const e = wrlError(r.status, r.text);
  if (r.status === 409 && e.code === 'DUPLICATE_CONTACT') return { ok: true, dupe: true, message: `Already in World Radio League${without}` };
  if (e.code === 'LOGBOOK_REQUIRED') return { ok: false, message: 'World Radio League needs a logbook: pick one in Settings → Accounts' };
  if (r.status === 401) return { ok: false, message: `World Radio League refused the API key (${e.code || 401})` };
  if (r.status === 403) return { ok: false, message: `World Radio League: ${e.code === 'MEMBERSHIP_REQUIRED' ? 'API access needs a WRL membership' : e.message}` };
  if (r.status === 429) return { ok: false, message: 'World Radio League rate limit; will retry later' };
  return { ok: false, message: `World Radio League ${r.status}${e.code ? ` ${e.code}` : ''}: ${e.message}` };
}

/** Check a WRL key: GET /v1/me. */
export async function wrlCheck(key: string): Promise<string> {
  const r = await httpRequest('GET', `${WRL}/me`, wrlHeaders(key));
  if (r.status !== 200) { const e = wrlError(r.status, r.text); throw new Error(`${r.status} ${e.code || ''} ${e.message}`.trim()); }
  const j = JSON.parse(r.text) as Record<string, any>;
  const d = j.data ?? j;
  const def = d.defaultLogbook?.resolution;
  return `Key OK${d.membershipTier ? ` (${d.membershipTier})` : ''}${def === 'none' || def === 'ambiguous' ? ' — pick a logbook below' : ''}`;
}

/** The account's logbooks (GET /v1/logbooks, paged). */
export async function wrlLogbooks(key: string): Promise<{ id: string; name: string; call: string; locked: boolean }[]> {
  const out: { id: string; name: string; call: string; locked: boolean }[] = [];
  let cursor = '';
  for (let page = 0; page < 10; page++) {
    const r = await httpRequest('GET', `${WRL}/logbooks?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, wrlHeaders(key));
    if (r.status !== 200) { const e = wrlError(r.status, r.text); throw new Error(`${r.status} ${e.code} ${e.message}`.trim()); }
    const j = JSON.parse(r.text) as { data?: Record<string, any>[]; meta?: { nextCursor?: string | null } };
    for (const b of j.data ?? []) out.push({ id: String(b.id), name: String(b.name ?? 'Logbook'), call: String(b.defaultCallSign ?? ''), locked: !!b.isLocked });
    cursor = j.meta?.nextCursor ?? '';
    if (!cursor) break;
  }
  return out;
}

// ---------------- eQSL.cc ----------------
// Real-time upload: ImportADIF.cfm with ADIFData = a one-record ADIF whose header carries EQSL_USER/EQSL_PSWD.
export interface EqslCreds { user: string; password: string; nickname: string }
const af = (k: string, v: string | number | undefined) => (v === undefined || v === '' ? '' : `<${k}:${String(v).length}>${v} `);
export function eqslAdif(c: EqslCreds, q: Qso): string {
  const d = new Date(q.timeOn).toISOString();
  const m = adifModeOf(q);
  const b = bandOf(q.freqHz);
  const msg = [q.theirRef ? `${q.theirSig ?? ''} ${q.theirRef}`.trim() : '', q.myRef ? `de ${q.myRef}` : ''].filter(Boolean).join(' ');
  return `DitDahDeck upload ${af('ADIF_VER', '3.1.4')}${af('EQSL_USER', c.user.toUpperCase())}${af('EQSL_PSWD', c.password)}${af('PROGRAMID', 'DitDahDeck')}<EOH>\n`
    + af('CALL', q.call.toUpperCase()) + af('QSO_DATE', d.slice(0, 10).replace(/-/g, '')) + af('TIME_ON', d.slice(11, 16).replace(':', ''))
    + af('BAND', b ? `${b.name}m` : undefined) + af('FREQ', (q.freqHz / 1e6).toFixed(6)) + af('MODE', m.mode) + af('SUBMODE', m.mode === 'SSB' ? undefined : m.submode)
    + af('RST_SENT', q.rstSent) + af('QSLMSG', msg.slice(0, 240))
    + af('APP_EQSL_QTH_NICKNAME', c.nickname) + '<EOR>';
}
export async function eqslInsert(c: EqslCreds, q: Qso): Promise<UploadResult> {
  const body = new URLSearchParams({ ADIFData: eqslAdif(c, q) }).toString();
  const r = await httpRequest('POST', 'https://www.eqsl.cc/qslcard/ImportADIF.cfm', { 'Content-Type': 'application/x-www-form-urlencoded' }, body);
  const t = r.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  if (/Result:\s*1 out of 1 records added/i.test(t)) return { ok: true, message: 'Uploaded to eQSL' };
  if (/duplicate/i.test(t)) return { ok: true, dupe: true, message: 'Already in eQSL' };
  const err = t.match(/(Error:[^.]*\.?|Warning:[^.]*\.?)/i)?.[1] ?? (r.status !== 200 ? `HTTP ${r.status}` : t.slice(0, 160));
  return { ok: false, message: `eQSL: ${err.trim()}` };
}
/** eQSLs received since a date (YYYYMMDD) as ADIF: DownloadInBox.cfm answers with a page linking to the .adi file. */
export async function eqslInbox(c: EqslCreds, since: string): Promise<string> {
  const qs = new URLSearchParams({ UserName: c.user.toUpperCase(), Password: c.password, RcvdSince: since, ...(c.nickname ? { QTHNickname: c.nickname } : {}) });
  const r = await httpRequest('GET', `https://www.eqsl.cc/qslcard/DownloadInBox.cfm?${qs}`);
  const link = r.text.match(/href="?([^"\s>]*\.adi)"?/i)?.[1];
  if (!link) {
    const t = r.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    if (/no records|you have no/i.test(t)) return '';
    throw new Error(t.match(/Error:[^.]*/i)?.[0] ?? 'eQSL sent no file');
  }
  const url = new URL(link, 'https://www.eqsl.cc/qslcard/').toString();
  const f = await httpRequest('GET', url);
  if (f.status !== 200) throw new Error(`eQSL file HTTP ${f.status}`);
  return f.text;
}

// ---------------- LoTW ----------------
/** TQSL's exit codes (command-line mode). */
export const TQSL_CODES: Record<number, string> = {
  0: 'Signed and uploaded to LoTW', 1: 'Cancelled', 2: 'Rejected by LoTW', 3: 'Unexpected reply from LoTW', 4: 'TQSL error',
  5: 'TQSL library error', 6: 'Could not open the file', 7: 'Could not write the file', 8: 'Nothing new to upload (all already sent)',
  9: 'Uploaded; some QSOs were duplicates or outside the certificate\'s dates', 10: 'TQSL command error', 11: 'Could not connect to LoTW',
};
export const tqslOk = (code: number) => code === 0 || code === 8 || code === 9;

/** ADIF for TQSL: only the fields LoTW uses, one record per QSO. */
export function lotwAdif(list: Qso[]): string {
  const f = (k: string, v: string | number | undefined) => (v === undefined || v === '' ? '' : `<${k}:${String(v).length}>${v} `);
  return `DitDahDeck LoTW export\n<ADIF_VER:5>3.1.4 <PROGRAMID:7>DitDahDeck <EOH>\n` + list.map((q) => {
    const d = new Date(q.timeOn);
    const m = adifModeOf(q);
    const b = bandOf(q.freqHz);
    return f('CALL', q.call.toUpperCase()) + f('QSO_DATE', d.toISOString().slice(0, 10).replace(/-/g, '')) + f('TIME_ON', d.toISOString().slice(11, 19).replace(/:/g, ''))
      + f('BAND', b ? `${b.name}m` : undefined) + f('FREQ', (q.freqHz / 1e6).toFixed(6))
      + f('MODE', m.mode) + f('SUBMODE', m.mode === 'SSB' ? undefined : m.submode) + f('STATION_CALLSIGN', q.myCall?.toUpperCase()) + '<EOR>\n';
  }).join('');
}

/** LoTW confirmations (QSL'd records) since a date, as ADIF. Needs the LoTW website login (not the TQSL certificate). */
export async function lotwConfirmations(user: string, password: string, since: string): Promise<string> {
  const qs = new URLSearchParams({ login: user, password, qso_query: '1', qso_qsl: 'yes', qso_qslsince: since, qso_qsldetail: 'yes', qso_mydetail: 'yes' });
  const r = await httpRequest('GET', `https://lotw.arrl.org/lotwuser/lotwreport.adi?${qs}`);
  if (r.status !== 200) throw new Error(`LoTW HTTP ${r.status}`);
  if (!/<eoh>/i.test(r.text)) throw new Error(/password|incorrect|login/i.test(r.text) ? 'LoTW didn\'t accept the username/password' : 'LoTW sent an unexpected reply');
  return r.text;
}

/** Key for matching a QSO to a confirmation: call + band + mode class + UTC date. */
export function confirmKey(call: string, band: string, mode: string, date: string): string {
  const u = mode.toUpperCase();
  const cls = u === 'CW' ? 'CW' : ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE'].includes(u) ? 'PH' : 'DG';
  return `${call.toUpperCase().split('/').sort((a, b) => b.length - a.length)[0]}|${band.toLowerCase()}|${cls}|${date}`;
}

// Which QSOs have gone where (by QSO id), kept on this device.
const KEY = 'ditdahdeck.uploads.v1';
type Done = { qrz: string[]; clublog: string[]; wrl: string[]; lotw: string[]; eqsl: string[]; hamqth: string[]; wavelog: string[]; ham365: string[] };
const empty = (): Done => ({ qrz: [], clublog: [], wrl: [], lotw: [], eqsl: [], hamqth: [], wavelog: [], ham365: [] });
const read = (): Done => { try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return empty(); } };
export type UploadTarget = keyof Done;
export function isUploaded(where: keyof Done, id: string) { return read()[where].includes(id); }
export function markUploaded(where: keyof Done, id: string) {
  const d = read();
  if (!d[where].includes(id)) d[where].push(id);
  d[where] = d[where].slice(-20000);
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* full */ }
}
