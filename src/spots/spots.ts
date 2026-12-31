// Spot aggregation. Primary source: Spothole (spothole.app), which combines POTA, SOTA, WWFF,
// WWBOTA, LLOTA, Tiles on the Air, GMA, HEMA, ZLOTA, WOTA, BOTA, WWTOTA, DX clusters and RBN.
// Extra sources (e.g. HOTA) plug in through SpotSource.
import { httpGetJson } from '../platform';

import { canonRef, NORMALIZED_REFS, PROGRAMS } from '../programs';
export { PROGRAMS };
/**
 * Programs with no spotting site of their own: their spots are DX cluster spots that name them in the comment
 * ("DTMBA I-1616 RM", "JCC 1001"), picked out by commentPrograms().
 */
export const COMMENT_PROGRAMS = ['DTMBA', 'JCC', 'DFCF', 'IIA', 'USI', 'Towers'];
/** Programs you can't activate yourself (they're kinds of spot, not places). */
export const SPOT_ONLY_PROGRAMS = ['DXpedition', 'QRP', 'Satellite', 'Contest'];

export interface Spot {
  id: string;
  call: string;
  freqHz: number;
  mode: string;        // CW, SSB, FT8, ...
  sig: string;         // primary program (POTA, SOTA, ...) or 'DX'
  sigs: string[];      // all programs on this spot (POTA + WWFF dual activations etc.)
  refs: { id: string; name?: string; sig?: string }[];
  time: number;        // epoch ms
  comment: string;
  spotter: string;
  source: string;
  skimmer: boolean;
  qrt: boolean;
  lat?: number;
  lon?: number;
  continent?: string;  // EU, NA, SA, AS, AF, OC
  location?: string;   // state / country text
  opName?: string;     // operator name when the source knows it
  /** After merging: how many spots were combined, and where they came from. */
  merged?: number;
  sources?: string[];
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

export interface SpotSource {
  name: string;
  fetch(): Promise<Spot[]>;
}

type Raw = Record<string, unknown>;


export function normalizeSpothole(raw: Raw): Spot | null {
  const freq = Number(raw.freq);
  const call = String(raw.dx_call ?? '');
  if (!call || !freq) return null;
  const t = Number(raw.time);
  // API v3: activities[] + activity_refs[]; older v1: sig + sig_refs[].
  const acts: string[] = Array.isArray(raw.activities) ? (raw.activities as unknown[]).map(String)
    : raw.sig ? [String(raw.sig)] : [];
  const refsRaw = Array.isArray(raw.activity_refs) ? raw.activity_refs : raw.sig_refs;
  const refs = Array.isArray(refsRaw)
    ? (refsRaw as unknown[]).flatMap((r) => {
      if (typeof r === 'string') return [{ id: r }];
      const o = (r ?? {}) as Raw;
      const id = String(o.id ?? o.ref ?? '');
      const act = o.activity ? String(o.activity) : o.sig ? String(o.sig) : undefined;
      return id ? [{ id: act && NORMALIZED_REFS.has(act) ? canonRef(act, id) : id, name: o.name ? String(o.name) : undefined, sig: act }] : [];
    })
    : [];
  const primary = acts.find((a) => PROGRAMS.includes(a)) ?? acts[0];
  return commentPrograms({
    id: String(raw.id ?? `${call}-${freq}-${t}`),
    call,
    freqHz: freq < 100_000 ? freq * 1000 : freq,
    mode: String(raw.mode ?? '').toUpperCase(),
    sig: primary ?? 'DX',
    sigs: acts.length ? acts : ['DX'],
    refs,
    time: t > 1e12 ? t : t * 1000,
    comment: String(raw.comment ?? ''),
    spotter: String(raw.de_call ?? ''),
    source: String(raw.source ?? ''),
    skimmer: Boolean(raw.from_skimmer),
    qrt: Boolean(raw.qrt) || isQrt(String(raw.comment ?? '')),
    lat: num(raw.dx_latitude),
    lon: num(raw.dx_longitude),
    continent: raw.dx_continent ? String(raw.dx_continent) : undefined,
    location: raw.dx_qth && primary ? String(raw.dx_qth) : raw.dx_country ? String(raw.dx_country) : undefined,
    opName: raw.dx_name ? String(raw.dx_name) : undefined,
  });
}

/**
 * DFCF (French castles) too. DTMBA (Italian award: references like I-1616, often with the province, "DTMBA I-1616 RM") and JCC (Japan Century
 * Cities, JARL: 4–6 digit city numbers, "JCC 1001") from a spot's comment. The spot keeps its other programs.
 */
export function commentPrograms(s: Spot): Spot {
  const c = s.comment.toUpperCase();
  const add = (sig: string, id: string) => {
    if (!s.refs.some((r) => r.id === id)) s.refs = [...s.refs, { id, sig }];
    if (!s.sigs.includes(sig)) s.sigs = s.sigs.filter((x) => x !== 'DX').concat(sig);
    if (s.sig === 'DX') s.sig = sig;
  };
  const d = /\bDTMBA\b[\s:#.-]*(?:I\s*-?\s*)?(\d{1,4})(?:\s*[-.]?\s*([A-Z]{2})\b)?/.exec(c);
  if (d) add('DTMBA', `I-${d[1].padStart(4, '0')}${d[2] && d[2] !== 'QS' ? ` ${d[2]}` : ''}`);
  const j = /\bJCC\b[\s:#.-]*(\d{4,6})\b/.exec(c);
  if (j) add('JCC', j[1]);
  // DFCF (French castles and fortifications): "DFCF-42044", "DFCF 11126", older "DFCF 37-095".
  const f = /\bDFCF\b[\s:#.-]*(\d{2,3})(\s*-\s*)?(\d{3})\b/.exec(c);
  if (f) add('DFCF', f[2] ? `${f[1]}-${f[3]}` : `${f[1]}${f[3]}`);
  // IIA (Italian Islands Award, ARI): group letter + 3 digits, "IIA-Q001"; before 2013 province + digits, "IIA-SC001".
  const ii = /\bIIA\b[\s:#.-]*([A-Z]{1,2})\s*-?\s*(\d{3})\b/.exec(c);
  if (ii) add('IIA', `${ii[1]}${ii[2]}`);
  // USI (US Islands): state + 3 digits, maybe a lake/river/shore letter: "USI ME015S", "USI NC-001". Kept as ME015.
  const us = /\bUSI\b[\s:#.-]*([A-Z]{2})\s*-?\s*(\d{3})[SLR]?\b/.exec(c);
  if (us) add('USI', `${us[1]}${us[2]}`);
  // Towers on the Air: a tower reference, "TOTA OKR-1320" (or just the reference: the R-prefix form is its own).
  const tw = /\b([A-Z0-9]{2,3}R)\s*-\s*(\d{4})\b/.exec(c);
  if (tw && (/\b(TOTA|TOWERS?)\b/.test(c) || s.sigs.includes('Towers'))) add('Towers', `${tw[1]}-${tw[2]}`);
  return s;
}

/**
 * Spothole feed, following its client guidance: one request for all programs (activity filter),
 * then only spots received since the last poll (received_since). Polled every couple of minutes.
 */
export class SpotholeFeed {
  private store = new Map<string, Spot>();
  private lastRx = 0;
  private dx: boolean | null = null;

  reset() { this.store.clear(); this.lastRx = 0; }

  async poll(includeDx: boolean): Promise<Spot[]> {
    if (includeDx !== this.dx) { this.reset(); this.dx = includeDx; }
    const p = new URLSearchParams();
    if (!includeDx) p.set('needs_activity', 'true');
    if (this.lastRx) p.set('received_since', String(this.lastRx));
    else p.set('max_age', includeDx ? '1200' : '3600');
    const data = await httpGetJson(`https://spothole.app/api/v3/spots?${p}`);
    if (!Array.isArray(data)) throw new Error('Unexpected Spothole response');
    for (const r of data as Raw[]) {
      const s = normalizeSpothole(r);
      if (s) this.store.set(s.id, s);
      const rx = Number(r.received_time);
      if (Number.isFinite(rx) && rx > this.lastRx) this.lastRx = rx;
    }
    const cutoff = Date.now() - 3_600_000;
    for (const [id, s] of this.store) if (s.time < cutoff) this.store.delete(id);
    return [...this.store.values()];
  }
}

/** QRT detection as recommended by HOTA for all programs: the word QRT on its own. */
export const isQrt = (comment: string) => /\bQRT\b/i.test(comment);

/** History on the Air (cqhota.app). Public, no key; docs ask for at most 1 request / 10 s. */
export function normalizeHota(r: Raw): Spot | null {
  const call = String(r.callsign ?? '');
  const khz = Number(r.freq_khz);
  if (!call || !khz) return null;
  return {
    id: `hota-${r.id}`,
    call,
    freqHz: Math.round(khz * 1000),
    mode: String(r.mode ?? '').toUpperCase(),
    sig: 'HOTA',
    sigs: ['HOTA'],
    refs: r.reference ? [{ id: String(r.reference), name: r.reference_name ? String(r.reference_name) : undefined }] : [],
    time: Date.parse(String(r.created_at ?? '')) || Date.now(),
    comment: String(r.comment ?? ''),
    spotter: r.spotter ? String(r.spotter) : call,
    source: 'HOTA',
    skimmer: false,
    qrt: Boolean(r.ended) || isQrt(String(r.comment ?? '')),
    lat: num(r.lat),
    lon: num(r.lon),
    location: r.county ? String(r.county) : undefined,
  };
}

export const hotaSource: SpotSource = {
  name: 'HOTA',
  async fetch() {
    const data = await httpGetJson('https://cqhota.app/api/v1/spots?limit=200');
    const list = Array.isArray(data) ? data : Array.isArray((data as Raw)?.spots) ? (data as Raw).spots as unknown[] : [];
    return list.map((r) => normalizeHota(r as Raw)).filter((s): s is Spot => s !== null);
  },
};


/** Fallback if Spothole is unreachable: POTA's official feed. */
export const potaSource: SpotSource = {
  name: 'POTA',
  async fetch() {
    const data = await httpGetJson('https://api.pota.app/spot/activator');
    if (!Array.isArray(data)) return [];
    return (data as Raw[]).map((r) => ({
      id: `pota-${r.spotId}`,
      call: String(r.activator ?? ''),
      freqHz: Number(r.frequency) * 1000,
      mode: String(r.mode ?? '').toUpperCase(),
      sig: 'POTA',
      sigs: ['POTA'],
      refs: [{ id: String(r.reference ?? ''), name: r.name ? String(r.name) : undefined }],
      time: Date.parse(String(r.spotTime ?? '') + 'Z'),
      comment: String(r.comments ?? ''),
      spotter: String(r.spotter ?? ''),
      source: 'POTA',
      skimmer: String(r.spotter ?? '').includes('-#'),
      qrt: isQrt(String(r.comments ?? '')),
      lat: num(r.latitude),
      lon: num(r.longitude),
      location: r.locationDesc ? String(r.locationDesc) : undefined,
      continent: undefined as string | undefined,
    })).filter((s) => s.call && s.freqHz);
  },
};

export interface SpotFilter {
  sigs: Set<string>;      // empty = all xOTA programs
  includeDx: boolean;
  band: string | null;    // e.g. '20' or null for all
  modes: Set<string>;     // empty = all; values CW / SSB / DATA
  maxAgeMin: number;
  hideQrt: boolean;
}

/** Filter key: CW, SSB (all phone modes) or the specific data mode (FT8, FT4, RTTY, PSK, JS8…). */
export function modeKey(m: string): string {
  const u = m.toUpperCase();
  if (u === 'CW') return 'CW';
  if (['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV', 'DIGITALVOICE'].includes(u)) return 'SSB';
  if (u.startsWith('PSK') || u.startsWith('BPSK') || u.startsWith('QPSK')) return 'PSK';
  if (u.startsWith('RTTY')) return 'RTTY';
  if (u.startsWith('JS8')) return 'JS8';
  if (u.startsWith('MFSK')) return 'MFSK';
  if (u.startsWith('OLIVIA')) return 'OLIVIA';
  if (u.startsWith('CONTESTI')) return 'CONTESTIA';
  if (u.startsWith('DOMINO') || u.startsWith('DOMX')) return 'DOMINO';
  if (u.startsWith('THOR')) return 'THOR';
  if (u.startsWith('MT63')) return 'MT63';
  return u || 'OTHER';
}
export const DATA_MODES = ['FT8', 'FT4', 'JTTY', 'JS8', 'PSK', 'RTTY', 'FSK', 'OLIVIA', 'CONTESTIA', 'MFSK', 'DOMINO', 'THOR', 'MT63', 'SSTV'];
/** Generic labels that aren't a mode you can pick (the individual data modes are listed instead). */
export const NOT_A_MODE = new Set(['DATA', 'DIGI', 'DIGITAL', 'OTHER', '']);

export const modeClass = (m: string) =>
  m === 'CW' ? 'CW' : ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE'].includes(m) ? 'SSB' : m ? 'DATA' : 'OTHER';

/**
 * One line per station on a frequency: spots of the same call within 2 kHz (from POTA, WWFF, the DX cluster,
 * RBN, HOTA…) are merged. The newest spot gives the time, frequency, mode and comment; programs, references
 * and sources are combined.
 */
export function mergeSpots(spots: Spot[], toleranceHz = 2000): Spot[] {
  const byCall = new Map<string, Spot[]>();
  for (const s of [...spots].sort((a, b) => b.time - a.time)) {
    const call = s.call.toUpperCase();
    const groups = byCall.get(call) ?? byCall.set(call, []).get(call)!;
    const g = groups.find((x) => Math.abs(x.freqHz - s.freqHz) <= toleranceHz);
    if (!g) { groups.push({ ...s, sigs: [...s.sigs], refs: [...s.refs], sources: [s.source] }); continue; }
    // g is newer: fill in what it lacks from the older spot.
    for (const x of s.sigs) if (!g.sigs.includes(x)) g.sigs.push(x);
    for (const r of s.refs) if (!g.refs.some((y) => y.id.toUpperCase() === r.id.toUpperCase())) g.refs.push(r);
    if (!g.sources!.includes(s.source)) g.sources!.push(s.source);
    if (g.sig === 'DX' && s.sig !== 'DX') g.sig = s.sig;
    if (g.sigs.length > 1) g.sigs = g.sigs.filter((x) => x !== 'DX');
    if (g.lat === undefined && s.lat !== undefined) { g.lat = s.lat; g.lon = s.lon; }
    g.location ??= s.location; g.continent ??= s.continent; g.opName ??= s.opName;
    if (!g.mode && s.mode) g.mode = s.mode;
    g.merged = (g.merged ?? 1) + 1;
  }
  return [...byCall.values()].flat();
}

export function filterSpots(spots: Spot[], f: SpotFilter, bandOfHz: (hz: number) => string | null): Spot[] {
  const now = Date.now();
  return mergeSpots(spots)
    // All programs: every program spot, plus plain DX spots if they're included. Specific programs: only spots
    // tagged with one of them (plain DX spots only when DX itself is picked).
    .filter((s) => (f.sigs.size === 0 ? s.sig !== 'DX' || f.includeDx : s.sig === 'DX' ? f.sigs.has('DX') : s.sigs.some((x) => f.sigs.has(x))))
    .filter((s) => !f.band || bandOfHz(s.freqHz) === f.band)
    .filter((s) => f.modes.size === 0 || f.modes.has(modeKey(s.mode)))
    .filter((s) => now - s.time <= f.maxAgeMin * 60_000)
    .filter((s) => !(f.hideQrt && s.qrt))
    .sort((a, b) => b.time - a.time);
}

/** Suggest the rig mode for a spot. */
export function rigModeForSpot(s: Spot): 'CW' | 'USB' | 'LSB' | 'DATA-U' | 'AM' | 'FM' | null {
  const c = modeClass(s.mode);
  if (c === 'CW') return 'CW';
  if (s.mode === 'AM') return 'AM';
  if (s.mode === 'FM') return 'FM';
  if (c === 'SSB') return s.freqHz < 10_000_000 && !(s.freqHz >= 5_330_000 && s.freqHz <= 5_410_000) ? 'LSB' : 'USB';
  if (c === 'DATA') return 'DATA-U';
  return null;
}
