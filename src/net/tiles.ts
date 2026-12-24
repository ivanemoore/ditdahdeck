// Tiles on the Air (tilesontheair.com): self-spots with the Offline Spot Gateway PIN, and
// activation logs (ADIF + details) with the API key from the Tiles Profile page.
// API: https://tilesontheair.com/Resources (REST API for Developers).
import { httpPostJson, httpRequest } from '../platform';
import { adifHeader, toAdifRecord, type Qso } from '../log/qso';
import { actsOf, forRef, type ActGroup } from '../actfiles';
import { gridToLatLon } from '../geo';

export const TILES_API = 'https://icneuzxitdqtofutxbla.supabase.co/functions/v1';

const TILES_MODES = ['SSB', 'CW', 'FT8', 'FT4', 'FT2', 'FM', 'DMR', 'D-STAR', 'M17', 'AX.25', 'JS8Call', 'PSK31', 'Olivia', 'VarAC'];
/** The app's mode name in the list Tiles accepts. */
export function tilesMode(m: string): string {
  const u = m.toUpperCase();
  if (u === 'USB' || u === 'LSB' || u === 'AM') return 'SSB';
  if (u.startsWith('CW')) return 'CW';
  if (u === 'DSTAR' || u === 'D-STAR') return 'D-STAR';
  if (u === 'JS8') return 'JS8Call';
  if (u.startsWith('PSK')) return 'PSK31';
  if (u.startsWith('OLIVIA')) return 'Olivia';
  if (u === 'PKT' || u === 'PACKET' || u === 'AX25') return 'AX.25';
  return TILES_MODES.find((x) => x.toUpperCase() === u) ?? 'Other';
}

export interface TilesResult { ok: boolean; message: string; network?: boolean; id?: string; points?: number }

const errorOf = (status: number, text: string): string => {
  let msg = '';
  try { const j = JSON.parse(text) as { error?: string; message?: string }; msg = j.error ?? j.message ?? ''; } catch { msg = text.slice(0, 160); }
  if (status === 401) return `Tiles refused the ${msg ? `login: ${msg}` : 'callsign, PIN or key'}`;
  if (status === 429) return 'Tiles says too many requests; try again in a minute';
  return `Tiles: HTTP ${status}${msg ? ` ${msg}` : ''}`;
};

/** Self-spot straight to Tiles (needs the operator's Offline Spot Gateway PIN). */
export async function tilesSelfSpot(call: string, pin: string, grid: string, freqHz: number, mode: string, comment: string): Promise<TilesResult> {
  const qrt = /\bQRT\b/i.test(comment);
  const body: Record<string, unknown> = qrt
    ? { call_sign: call.toUpperCase(), pin, qrt: true }
    : { call_sign: call.toUpperCase(), pin, grid, freq: (freqHz / 1000).toFixed(1), mode: tilesMode(mode), comment: comment.slice(0, 200) };
  try {
    const r = await httpPostJson(`${TILES_API}/self-spot`, body);
    if (r.status >= 200 && r.status < 300) return { ok: true, message: qrt ? 'QRT sent' : 'Spotted' };
    return { ok: false, message: errorOf(r.status, r.text) };
  } catch (e) { return { ok: false, message: (e as Error).message, network: true }; }
}

const WSJT = /^(FT8|FT4|FT2|FST4W?|Q65|JT65|JT9|JT4|MSK144|WSPR)$/i;
/** Regular and FT8-family contacts, as Tiles counts them. */
export const tilesCounts = (qsos: Qso[]) => {
  const ft8 = qsos.filter((q) => WSJT.test(q.mode) || WSJT.test(q.submode ?? '')).length;
  return { qso: qsos.length - ft8, ft8 };
};
/** QRP on HF: every contact at 10 W or less (power known) and at least one on 160–10 m. */
export const looksQrp = (qsos: Qso[]) =>
  qsos.length > 0 && qsos.every((q) => q.powerW != null && q.powerW > 0 && q.powerW <= 10) && qsos.some((q) => q.freqHz >= 1.8e6 && q.freqHz <= 29.7e6);

const TYPE_OF: Record<string, string> = { POTA: 'Park', SOTA: 'Summit', WWFF: 'Flora & Fauna', IOTA: 'Island', USI: 'Island', ILLW: 'Lighthouse', COTA: 'Castle' };

/** The other programmes this tile activation stacked with (from the same QSOs). */
export function stackedWith(g: ActGroup): { types: string[]; pota: string[]; sota: string[] } {
  const types = new Set(['Tile']), pota = new Set<string>(), sota = new Set<string>();
  for (const q of g.qsos) for (const a of actsOf(q)) {
    if (a.sig === 'Tiles') continue;
    if (TYPE_OF[a.sig]) types.add(TYPE_OF[a.sig]);
    if (a.sig === 'POTA') pota.add(a.ref.toUpperCase());
    if (a.sig === 'SOTA') sota.add(a.ref.toUpperCase());
  }
  return { types: [...types], pota: [...pota], sota: [...sota] };
}

export interface TilesExtras {
  distance?: number; elevation?: number; carry?: number;
  qrp?: boolean; pets?: boolean; kids?: boolean; winlink?: boolean; aprs?: boolean; varac?: boolean; adaptive?: boolean;
  isPublic?: boolean; notes?: string; lat?: number; lon?: number;
}

/** The ADIF Tiles gets: every QSO of that tile and day, with STATION_CALLSIGN and MY_GRIDSQUARE filled in. */
export function tilesAdif(g: ActGroup, myCall: string, version: string): string {
  return adifHeader('DitDahDeck', version) + g.qsos.map((q) => toAdifRecord({ ...forRef(q, 'Tiles', g.ref), myCall: q.myCall || myCall, myGrid: q.myGrid && q.myGrid.toUpperCase().startsWith(g.ref.toUpperCase()) ? q.myGrid : g.ref })).join('\n') + '\n';
}

/** The activation fields Tiles asks for. */
export function tilesFields(g: ActGroup, myCall: string, x: TilesExtras): Record<string, string> {
  const pos = x.lat != null && x.lon != null ? [x.lat, x.lon] : gridToLatLon(g.ref) ?? [0, 0];
  const st = stackedWith(g);
  const n = tilesCounts(g.qsos);
  const f: Record<string, string> = {
    call_sign: (myCall || g.qsos[0]?.myCall || '').toUpperCase(),
    activation_type: st.types.join(','),
    latitude: pos[0].toFixed(5), longitude: pos[1].toFixed(5),
    maidenhead_grid: g.ref, activation_date: g.date,
    qso_count: String(n.qso), ft8_qso_count: String(n.ft8),
    qrp_activation: String(!!x.qrp), with_pets: String(!!x.pets), with_kids: String(!!x.kids),
    winlink_sent: String(!!x.winlink), aprs_sent: String(!!x.aprs), varac_sent: String(!!x.varac),
    adaptive_sport: String(!!x.adaptive), is_public: String(x.isPublic !== false),
  };
  if (x.distance) f.distance = String(x.distance);
  if (x.elevation) f.elevation_gain = String(Math.round(x.elevation));
  if (x.carry) f.ruck_weight = String(x.carry);
  if (st.pota.length) f.pota_ref = st.pota.join(',');
  if (st.sota.length) f.sota_ref = st.sota[0];
  if (x.notes?.trim()) f.notes = x.notes.trim();
  return f;
}

/** multipart/form-data with plain fields and one file. */
export function multipart(fields: Record<string, string>, file: { field: string; name: string; text: string }, boundary = `----DitDahDeck${Math.random().toString(16).slice(2)}`): { body: string; type: string } {
  const parts = Object.entries(fields).map(([k, v]) => `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`);
  parts.push(`--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name.replace(/"/g, '')}"\r\nContent-Type: application/octet-stream\r\n\r\n${file.text}\r\n`);
  return { body: parts.join('') + `--${boundary}--\r\n`, type: `multipart/form-data; boundary=${boundary}` };
}

/** Send one tile activation (details + ADIF) with the user's Tiles API key. */
export async function sendTilesActivation(key: string, g: ActGroup, myCall: string, version: string, x: TilesExtras): Promise<TilesResult> {
  const fields = tilesFields(g, myCall, x);
  const name = `${fields.call_sign}@${g.ref}-${g.date.replace(/-/g, '')}.adi`;
  const m = multipart(fields, { field: 'adif', name, text: tilesAdif(g, myCall, version) });
  try {
    const r = await httpRequest('POST', `${TILES_API}/activations`, { 'x-api-key': key, 'Content-Type': m.type, Accept: 'application/json' }, m.body);
    if (r.status >= 200 && r.status < 300) {
      let id: string | undefined, points: number | undefined;
      try { const j = JSON.parse(r.text) as { activation?: { id?: string; points?: number } }; id = j.activation?.id; points = j.activation?.points; } catch { /* not JSON */ }
      return { ok: true, id, points, message: points != null ? `Sent to Tiles: ${points} points` : 'Sent to Tiles' };
    }
    return { ok: false, message: errorOf(r.status, r.text) };
  } catch (e) { return { ok: false, message: (e as Error).message, network: true }; }
}
