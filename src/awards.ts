// Award progress from your log: Worked All States, DXCC, grids, POTA parks hunted and activated.
import { bandOf } from './bands';
import type { DxccInfo } from './dxcc';
import type { Qso } from './log/qso';

export const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];
const US_DXCC = new Set([291, 6, 110]); // USA, Alaska, Hawaii

export type ModeClass = '' | 'CW' | 'PHONE' | 'DIGITAL';
export const modeClassOf = (m: string): Exclude<ModeClass, ''> =>
  m === 'CW' ? 'CW' : ['SSB', 'AM', 'FM', 'USB', 'LSB', 'PHONE'].includes(m) ? 'PHONE' : 'DIGITAL';

export interface AwardStats {
  states: Map<string, string>;        // state → first date
  dxcc: Map<number, { name: string; continent: string; first: string }>;
  grids: Map<string, string>;         // 4-char grid → first date
  parksHunted: Set<string>;
  parksActivated: Map<string, number>; // park → valid activations (≥10 QSOs in a UTC day)
  qsos: number;
}

export function computeAwards(list: Qso[], dxccOf: (call: string) => DxccInfo | null, band = '', mode: ModeClass = ''): AwardStats {
  const s: AwardStats = { states: new Map(), dxcc: new Map(), grids: new Map(), parksHunted: new Set(), parksActivated: new Map(), qsos: 0 };
  const sorted = [...list].sort((a, b) => a.timeOn.localeCompare(b.timeOn));
  const activations = new Map<string, number>(); // "park|date" → count
  for (const q of sorted) {
    if (band && bandOf(q.freqHz)?.name !== band) continue;
    if (mode && modeClassOf(q.mode) !== mode) continue;
    s.qsos++;
    const date = q.timeOn.slice(0, 10);
    const d = dxccOf(q.call);
    const ent = q.dxcc ?? d?.dxcc;
    if (ent && !s.dxcc.has(ent)) s.dxcc.set(ent, { name: d?.dxcc === ent ? d.name : q.country ?? `DXCC ${ent}`, continent: d?.continent ?? '', first: date });
    const st = (q.state ?? '').toUpperCase().trim();
    if (st && US_STATES.includes(st) && (!ent || US_DXCC.has(ent)) && !s.states.has(st)) s.states.set(st, date);
    const g = (q.grid ?? '').slice(0, 4).toUpperCase();
    if (/^[A-R]{2}\d{2}$/.test(g) && !s.grids.has(g)) s.grids.set(g, date);
    if (q.theirRef && (q.theirSig === 'POTA' || !q.theirSig)) for (const r of q.theirRef.split(',')) if (/^[A-Z0-9]{1,4}-\d{4,5}$/.test(r.trim())) s.parksHunted.add(r.trim());
    for (const a of q.myActs ?? []) if (a.sig === 'POTA') { const k = `${a.ref}|${date}`; activations.set(k, (activations.get(k) ?? 0) + 1); }
  }
  for (const [k, n] of activations) if (n >= 10) { const park = k.split('|')[0]; s.parksActivated.set(park, (s.parksActivated.get(park) ?? 0) + 1); }
  return s;
}

/** Bounds of a 4-character grid square: [[south, west], [north, east]]. */
export function gridBounds(g: string): [[number, number], [number, number]] {
  const G = g.toUpperCase();
  const lon = (G.charCodeAt(0) - 65) * 20 - 180 + Number(G[2]) * 2;
  const lat = (G.charCodeAt(1) - 65) * 10 - 90 + Number(G[3]);
  return [[lat, lon], [lat + 1, lon + 2]];
}

/** POTA activation files: one ADIF per park per UTC day, named CALL@PARK-YYYYMMDD.adi. */
export function potaGroups(list: Qso[]): { park: string; date: string; qsos: Qso[] }[] {
  const m = new Map<string, Qso[]>();
  for (const q of list) for (const a of q.myActs ?? (q.mySig === 'POTA' && q.myRef ? q.myRef.split(',').map((r) => ({ sig: 'POTA', ref: r.trim() })) : [])) {
    if (a.sig !== 'POTA') continue;
    const k = `${a.ref}|${q.timeOn.slice(0, 10)}`;
    (m.get(k) ?? m.set(k, []).get(k)!).push(q);
  }
  return [...m.entries()].map(([k, qsos]) => ({ park: k.split('|')[0], date: k.split('|')[1], qsos }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.park.localeCompare(b.park));
}
export const potaFileName = (call: string, park: string, date: string) => `${call.replace(/\//g, '_')}@${park}-${date.replace(/-/g, '')}.adi`;
/** The QSOs as they should appear in one park's file: MY_SIG/MY_POTA_REF set to that park only. */
export const forPark = (q: Qso, park: string): Qso => ({ ...q, mySig: 'POTA', myRef: park, myActs: [{ sig: 'POTA', ref: park }] });
