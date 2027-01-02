// ADIF reader: turns a logbook export (PoLo, WSJT-X, LoTW, QRZ, Log4OM…) into QSO records.
import { BANDS } from '../bands';
import type { Qso } from './qso';
import { canonSig } from '../programs';

/** Parse ADIF text into field maps, one per record. Handles headers, any case, and data-type suffixes. */
export function parseAdif(text: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  let i = 0;
  const eoh = text.search(/<eoh>/i);
  if (eoh >= 0 || !text.trimStart().startsWith('<')) i = eoh >= 0 ? eoh + 5 : 0;
  let rec: Record<string, string> = {};
  const enc = new TextEncoder();
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt < 0) break;
    const gt = text.indexOf('>', lt);
    if (gt < 0) break;
    const tag = text.slice(lt + 1, gt);
    const [nameRaw, lenRaw] = tag.split(':');
    const name = nameRaw.trim().toUpperCase();
    if (name === 'EOR') { if (Object.keys(rec).length) out.push(rec); rec = {}; i = gt + 1; continue; }
    if (name === 'EOH') { rec = {}; i = gt + 1; continue; }
    const len = Number(lenRaw);
    if (!Number.isFinite(len)) { i = gt + 1; continue; }
    // Programs disagree on whether lengths count UTF-8 bytes or characters. Try bytes, then characters,
    // and take whichever is followed by the next tag (or the end).
    let jb = gt + 1, bytes = 0;
    while (jb < text.length && bytes < len) { bytes += enc.encode(text[jb]).length; jb++; }
    const jc = Math.min(text.length, gt + 1 + len);
    const fits = (k: number) => /^\s*(<|$)/.test(text.slice(k, k + 64));
    const j = fits(jb) || !fits(jc) ? jb : jc;
    rec[name] = text.slice(gt + 1, j);
    i = j;
  }
  return out;
}

const BAND_START: Record<string, number> = Object.fromEntries(BANDS.map((b) => [`${b.name}M`, b.lo]));

/** One ADIF record → Qso (or null if it lacks call/date). */
export function adifToQso(r: Record<string, string>): Qso | null {
  const call = (r.CALL ?? '').trim().toUpperCase();
  const d = (r.QSO_DATE ?? '').trim();
  if (!call || !/^\d{8}$/.test(d)) return null;
  const t = ((r.TIME_ON ?? '0000') + '00').slice(0, 6);
  const timeOn = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}Z`;
  const mhz = parseFloat(r.FREQ ?? '');
  const freqHz = Number.isFinite(mhz) && mhz > 0 ? Math.round(mhz * 1e6) : BAND_START[(r.BAND ?? '').toUpperCase()] ?? 0;
  let mode = (r.MODE ?? '').toUpperCase();
  const sub = (r.SUBMODE ?? '').toUpperCase();
  if ((mode === 'MFSK' || mode === 'PSK') && sub) mode = sub;
  const potaRef = r.POTA_REF || (r.SIG?.toUpperCase() === 'POTA' ? r.SIG_INFO : '');
  const theirSig = potaRef ? 'POTA' : r.SOTA_REF ? 'SOTA' : r.WWFF_REF ? 'WWFF' : (r.SIG ? canonSig(r.SIG, r.SIG_INFO) : undefined);
  const theirRef = potaRef || r.SOTA_REF || r.WWFF_REF || r.SIG_INFO || undefined;
  // Several programs in one QSO (POTA_REF plus SIG=PARC, say): keep each reference with its program.
  const acts: { sig: string; ref: string }[] = [];
  const addActs = (sig: string, refs?: string) => { for (const x of (refs ?? '').split(',')) { const ref = x.trim().toUpperCase(); if (ref && !acts.some((a) => a.sig === sig && a.ref === ref)) acts.push({ sig, ref }); } };
  addActs('POTA', potaRef);
  addActs('SOTA', r.SOTA_REF);
  addActs('WWFF', r.WWFF_REF);
  if (r.SIG && r.SIG.toUpperCase() !== 'POTA') addActs(canonSig(r.SIG, r.SIG_INFO), r.SIG_INFO);
  const theirActs = new Set(acts.map((a) => a.sig)).size > 1 ? acts : undefined;
  return {
    id: `adif-${call}-${d}${t}-${freqHz}`, timeOn, call, freqHz, mode, submode: mode === 'SSB' ? sub || undefined : undefined,
    rstSent: r.RST_SENT ?? '', rstRcvd: r.RST_RCVD ?? '',
    name: r.NAME || undefined, qth: r.QTH || undefined, state: r.STATE || undefined, county: r.CNTY?.split(',').pop() || undefined,
    country: r.COUNTRY || undefined, grid: r.GRIDSQUARE || undefined,
    theirSig, theirRef: theirRef?.toUpperCase(), theirActs,
    myCall: r.STATION_CALLSIGN || r.OPERATOR || '', myGrid: r.MY_GRIDSQUARE || undefined,
    mySig: r.MY_POTA_REF ? 'POTA' : r.MY_SIG ? canonSig(r.MY_SIG, r.MY_SIG_INFO) : undefined, myRef: r.MY_POTA_REF || r.MY_SIG_INFO || undefined,
    comment: r.COMMENT || undefined,
    srx: r.SRX_STRING || r.SRX || undefined, stx: r.STX_STRING || r.STX || undefined, contestId: r.CONTEST_ID || undefined,
    powerW: Number(r.TX_PWR) > 0 ? Number(r.TX_PWR) : undefined,
    myRig: r.MY_RIG || undefined, myAntenna: r.MY_ANTENNA || undefined,
    dxcc: r.DXCC ? Number(r.DXCC) : undefined,
    cqz: Number(r.CQZ) > 0 ? Number(r.CQZ) : undefined, ituz: Number(r.ITUZ) > 0 ? Number(r.ITUZ) : undefined,
  };
}
