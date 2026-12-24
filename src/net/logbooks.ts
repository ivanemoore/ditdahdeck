// Downloading your log from the online logbooks that allow it, into DitDahDeck's imported logs (where they count
// for worked-before, hunting and awards, and sync to your other devices).
//   QRZ Logbook: ACTION=FETCH with the logbook's API key (QRZ only allows it with a QRZ subscription).
//   LoTW: lotwreport.adi with qso_qsl=no, which returns every QSO you've uploaded (not only confirmed ones).
//   Club Log: getadif.php with your email, password (an Application Password is best) and callsign.
// eQSL and World Radio League don't offer a way for apps to download your own log.
import { parseAdif, adifToQso } from '../log/adif';
import type { Qso } from '../log/qso';
import { httpRequest } from '../platform';
import type { UploadSettings } from './uploads';

const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
const form = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
const toQsos = (adif: string) => parseAdif(adif).map(adifToQso).filter((q): q is Qso => !!q);

export type Logbook = 'qrz' | 'lotw' | 'clublog';
export const LOGBOOK_NAMES: Record<Logbook, string> = { qrz: 'QRZ Logbook', lotw: 'LoTW', clublog: 'Club Log' };

/** Which logbooks have the account details needed, and what's missing for the others. */
export function logbookReady(u: UploadSettings): Record<Logbook, string> {
  return {
    qrz: u.qrzKey ? '' : 'Add your QRZ Logbook API key in Settings → Accounts.',
    lotw: u.lotwUser && u.lotwPassword ? '' : 'Add your LoTW website username and password in Settings → Accounts → LoTW.',
    clublog: u.clublogEmail && u.clublogPassword && u.clublogApi ? '' : 'Add your Club Log email, password and API key in Settings → Accounts.',
  };
}

/** The reply's fields (RESULT, COUNT, REASON…) and its ADIF, which QRZ sends with < and > written as &lt; &gt;. */
export function parseQrzReply(text: string): { fields: Record<string, string>; adif: string } {
  const at = text.indexOf('ADIF=');
  const head = at >= 0 ? text.slice(0, at) : text;
  let adif = at >= 0 ? text.slice(at + 5) : '';
  if (/%3C/i.test(adif) && !/</.test(adif)) { try { adif = decodeURIComponent(adif.replace(/\+/g, ' ')); } catch { /* leave it */ } }
  adif = adif.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const fields: Record<string, string> = {};
  for (const part of head.split('&')) { const i = part.indexOf('='); if (i > 0) fields[part.slice(0, i).toUpperCase()] = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' ')); }
  return { fields, adif };
}

export async function downloadQrz(key: string, progress: (n: number) => void): Promise<Qso[]> {
  const out: Qso[] = [];
  let after = 0;
  for (let page = 0; page < 400; page++) {
    const r = await httpRequest('POST', 'https://logbook.qrz.com/api', FORM, form({ KEY: key, ACTION: 'FETCH', OPTION: `MAX:250,AFTERLOGID:${after}` }));
    if (r.status !== 200) throw new Error(`QRZ HTTP ${r.status}`);
    const { fields, adif } = parseQrzReply(r.text);
    if (fields.RESULT === 'FAIL' || fields.RESULT === 'AUTH') {
      const why = fields.REASON || 'QRZ refused';
      // No matching records is reported as a failure too.
      if (/no.*(records|qsos)|count.*0/i.test(why) || fields.COUNT === '0') break;
      throw new Error(/subscri/i.test(why) ? 'QRZ only lets apps download a logbook with a QRZ subscription (XML level or higher).' : `QRZ: ${why}`);
    }
    const recs = parseAdif(adif);
    for (const rec of recs) { const q = adifToQso(rec); if (q) out.push(q); }
    progress(out.length);
    const ids = recs.map((x) => Number(x.app_qrzlog_logid ?? x.APP_QRZLOG_LOGID)).filter((n) => n > 0);
    if (recs.length < 250 || !ids.length) break;
    after = Math.max(...ids) + 1;
  }
  return out;
}

export async function downloadLotw(user: string, password: string): Promise<Qso[]> {
  const qs = new URLSearchParams({ login: user, password, qso_query: '1', qso_qsl: 'no', qso_qsorxsince: '1900-01-01', qso_mydetail: 'yes', qso_withown: 'yes' });
  const r = await httpRequest('GET', `https://lotw.arrl.org/lotwuser/lotwreport.adi?${qs}`);
  if (r.status !== 200) throw new Error(`LoTW HTTP ${r.status}`);
  if (!/<eoh>/i.test(r.text)) throw new Error(/password|incorrect|login/i.test(r.text) ? 'LoTW didn\'t accept the username/password' : 'LoTW sent an unexpected reply');
  return toQsos(r.text);
}

export async function downloadClublog(u: UploadSettings, call: string): Promise<Qso[]> {
  const r = await httpRequest('POST', 'https://clublog.org/getadif.php', FORM, form({ email: u.clublogEmail, password: u.clublogPassword, call: (u.clublogCall || call).toUpperCase(), api: u.clublogApi }));
  if (r.status === 403) throw new Error('Club Log didn\'t accept the email/password (an Application Password from Club Log works best)');
  if (r.status !== 200) throw new Error(`Club Log HTTP ${r.status}${r.text && r.text.length < 200 ? `: ${r.text.trim()}` : ''}`);
  if (!/<eoh>|<eor>/i.test(r.text)) throw new Error(`Club Log: ${r.text.trim().slice(0, 160) || 'empty reply'}`);
  return toQsos(r.text);
}
