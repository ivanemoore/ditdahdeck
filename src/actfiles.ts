// Activation log files for each programme, in the format each one asks for.
import { adifHeader, toAdifRecord, type Qso } from './log/qso';
import { bandOf } from './bands';
import { canonSig } from './programs';

export interface ActGroup { sig: string; ref: string; date: string; qsos: Qso[] }

/** QSO count each programme needs for a valid activation (shown as a hint). */
export const ACT_GOALS: Record<string, number> = { POTA: 10, SOTA: 4, WWFF: 44, WWBOTA: 25, LLOTA: 10, HOTA: 10, GMA: 4, HEMA: 4, IOTA: 1, SIOTA: 4, PARC: 10, USI: 1, Towers: 13, PPOTA: 5, WCA: 50, ARLHS: 1, WLOTA: 1, BOTA: 1 };

/** The references a QSO was logged under. */
export function actsOf(q: Qso): { sig: string; ref: string }[] {
  // Program names in their usual spelling: a QSO saved as "TILES" still lands in the Tiles uploads.
  if (q.myActs?.length) return q.myActs.map((a) => ({ ...a, sig: canonSig(a.sig, a.ref) }));
  if (q.mySig && q.myRef) return q.myRef.split(',').map((r) => ({ sig: canonSig(q.mySig!, r), ref: r.trim() })).filter((a) => a.ref);
  return [];
}

/** One group per programme + reference + UTC day, newest first. */
export function activationGroups(list: Qso[], sig?: string): ActGroup[] {
  const m = new Map<string, Qso[]>();
  for (const q of list) for (const a of actsOf(q)) {
    if (sig && a.sig !== sig) continue;
    const k = `${a.sig}|${a.ref.toUpperCase()}|${q.timeOn.slice(0, 10)}`;
    (m.get(k) ?? m.set(k, []).get(k)!).push(q);
  }
  return [...m.entries()].map(([k, qsos]) => {
    const [s, ref, date] = k.split('|');
    return { sig: s, ref, date, qsos: qsos.sort((x, y) => x.timeOn.localeCompare(y.timeOn)) };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.sig.localeCompare(b.sig) || a.ref.localeCompare(b.ref));
}

/**
 * Activations as outings: one reference's QSOs split wherever there's a gap of more than `gapH` hours, so an evening
 * activation that runs past 00:00 UTC stays one, and two trips to the same park on one day are two. `date` is the UTC
 * date of the outing's first QSO.
 */
export function activationOutings(list: Qso[], gapH = 3): ActGroup[] {
  const m = new Map<string, Qso[]>();
  for (const q of list) for (const a of actsOf(q)) {
    const k = `${a.sig}|${a.ref.toUpperCase()}`;
    (m.get(k) ?? m.set(k, []).get(k)!).push(q);
  }
  const out: ActGroup[] = [];
  for (const [k, qs] of m) {
    const [sig, ref] = k.split('|');
    qs.sort((x, y) => x.timeOn.localeCompare(y.timeOn));
    let cur: Qso[] = [];
    const flush = () => { if (cur.length) out.push({ sig, ref, date: cur[0].timeOn.slice(0, 10), qsos: cur }); cur = []; };
    for (const q of qs) {
      if (cur.length && Date.parse(q.timeOn) - Date.parse(cur[cur.length - 1].timeOn) > gapH * 3600_000) flush();
      cur.push(q);
    }
    flush();
  }
  return out.sort((a, b) => b.qsos[0].timeOn.localeCompare(a.qsos[0].timeOn) || a.sig.localeCompare(b.sig) || a.ref.localeCompare(b.ref));
}

/** The QSO as it belongs in one reference's file: only that reference as MY_ fields. */
export const forRef = (q: Qso, sig: string, ref: string): Qso => ({ ...q, mySig: sig, myRef: ref, myActs: [{ sig, ref }] });

const safe = (s: string) => s.replace(/[\/\\:*?"<>|]/g, '_');
const ymd = (date: string) => date.replace(/-/g, '');

// ---- SOTA: CSV "V2" (sotadata.org.uk → Upload log) ----
const sotaMode = (q: Qso) => {
  const m = q.mode.toUpperCase();
  if (m.startsWith('CW')) return 'CW';
  if (m === 'USB' || m === 'LSB' || m === 'SSB') return 'SSB';
  if (m === 'FM' || m === 'AM') return m;
  return 'Data';
};
const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function sotaCsv(g: ActGroup, myCall: string): string {
  return g.qsos.map((q) => {
    const t = new Date(q.timeOn).toISOString();
    const date = `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(2, 4)}`;
    const time = t.slice(11, 16).replace(':', '');
    const mhz = q.freqHz / 1e6;
    const s2s = q.theirSig === 'SOTA' ? (q.theirRef ?? '').split(',')[0].trim() : '';
    const others = q.theirRef && q.theirSig !== 'SOTA' ? `${q.theirSig ?? ''} ${q.theirRef}`.trim() : '';
    const notes = [others, q.comment ?? ''].filter(Boolean).join(' ');
    return ['V2', q.myCall || myCall, g.ref, date, time, `${Number(mhz.toFixed(4))}MHz`, sotaMode(q), q.call.toUpperCase(), s2s, notes].map((c) => csvCell(String(c))).join(',');
  }).join('\r\n') + '\r\n';
}

// ---- ADIF with the programme's MY_ fields ----
function adifFor(g: ActGroup, version: string): string {
  const rec = (q: Qso) => {
    let r = toAdifRecord(forRef(q, g.sig, g.ref));
    if (g.sig === 'IOTA') r = r.replace('<EOR>', `<MY_IOTA:${g.ref.length}>${g.ref}<EOR>`);
    return r;
  };
  return adifHeader('DitDahDeck', version) + g.qsos.map(rec).join('\n') + '\n';
}

/** url: where the programme takes the file (opened in the browser: sign in and upload it there). email: the log goes by
 *  email instead (WWFF: to your country's log manager). */
export interface ActFile { name: string; text: string; how: string; url?: string; email?: boolean }
const UPLOAD_URL: Record<string, string> = {
  POTA: 'https://pota.app/#/user/logs', SOTA: 'https://sotadata.org.uk/', LLOTA: 'https://llota.app/', HOTA: 'https://cqhota.app/',
  WWBOTA: 'https://wwbota.org/', GMA: 'https://www.cqgma.org/', Towers: 'https://wwtota.com/',
};

/** The file a programme wants for one activation group. */
export function activationFile(g: ActGroup, myCall: string, version: string): ActFile {
  const f = activationFile0(g, myCall, version);
  return { ...f, url: UPLOAD_URL[g.sig], email: g.sig === 'WWFF' || undefined };
}
function activationFile0(g: ActGroup, myCall: string, version: string): ActFile {
  const call = safe(myCall || g.qsos[0]?.myCall || 'CALL');
  const ref = safe(g.ref);
  switch (g.sig) {
    case 'POTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'pota.app → My Logs → Upload' };
    case 'SOTA':
      return { name: `${call}_${ref}_${ymd(g.date)}.csv`, text: sotaCsv(g, myCall), how: 'sotadata.org.uk → Upload log (CSV)' };
    case 'WWFF':
      // WWFF log naming: callsign@reference YYYYMMDD.adi
      return { name: `${call}@${ref} ${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'email it to your country\'s WWFF log manager (KFF in the US)' };
    case 'WWBOTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'wwbota.org → Upload log' };
    case 'HOTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'cqhota.app → upload log' };
    case 'GMA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'cqgma.org → Log upload (ADIF)' };
    case 'PARC':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'parc-community.com → upload log' };
    case 'Tiles':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'send to Tiles below, or tilesontheair.com → New Activation' };
    case 'Towers':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'wwtota.com → Upload (MY_SIG TOTA; register there first)' };
    case 'WCA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'wcagroup.org → send the log to the WCA group' };
    case 'PPOTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'PPOTA log (one file per UTC day; 5 different calls)' };
    case 'ARLHS':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'keep for QSLs; add the activation at wlol.arlhs.com' };
    case 'WLOTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'wlota.com → validation (log and documents)' };
    case 'BOTA':
      return { name: `${call}@BOTA-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'beachesontheair.com → enter the activation and its code' };
    case 'LLOTA':
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: 'llota.app → upload log' };
    default:
      return { name: `${call}@${ref}-${ymd(g.date)}.adi`, text: adifFor(g, version), how: `${g.sig} log upload (ADIF)` };
  }
}

/** Band label used in a few places (kept here so tests can use it). */
export const bandName = (hz: number) => { const b = bandOf(hz); return b ? `${b.name}m` : ''; };
