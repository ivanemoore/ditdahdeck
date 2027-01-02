// What each contest asks for, in a form the contest bar can use: the exchange's fields (with checks), what counts
// as a dupe, the multipliers, the QSO points and the operating-time rules. Keyed by the Cabrillo CONTEST: name.
// Written from each sponsor's rules (Jan 2027); a score marked `approx` is an estimate (see the rules for the real one).
import { US_STATES } from '../awards';

/** Kinds of exchange field, each with its own check. */
export type FieldKind =
  | 'nr' | 'state' | 'stateprov' | 'qth' | 'grid' | 'zone' | 'itu' | 'name' | 'power' | 'section' | 'sectionOrDx'
  | 'fdclass' | 'wfdclass' | 'prec' | 'check' | 'iota' | 'any' | 'nrOrState' | 'stateOrZone' | 'nrOrQth';
export interface ExchField { kind: FieldKind; label: string; optional?: boolean }
/** What a dupe (or a multiplier) is counted per: each band, each band and mode, each mode, or once in the contest. */
export type Scope = 'band' | 'bandmode' | 'bandsubmode' | 'mode' | 'once';
// bandmode: CW, phone and digital; bandsubmode: each mode by name (PRO DIGI: PSK63, FT4 and RTTY apart).
export type MultKind =
  | 'wpx' | 'dxcc' | 'dxccNotWVE' | 'naDxcc' | 'stateprov' | 'state' | 'section' | 'grid4' | 'grid2' | 'zone' | 'itu'
  | 'qth' | 'iota' | 'call' | 'bandmode';
export interface Mult { kind: MultKind; scope: Scope; label: string; notOwnDxcc?: boolean }
export type Points =
  | { t: 'fixed'; n: number }
  | { t: 'bymode'; cw: number; ph: number; dg: number }
  | { t: 'dxcc'; same: number; other: number }
  | { t: 'cqww' } | { t: 'cqwwrtty' } | { t: 'cqwpx' } | { t: 'iaru' } | { t: 'cq160' } | { t: 'arrl160' }
  | { t: 'distance'; same: number } | { t: 'wwdigi' } | { t: 'vhf' };
export interface ContestRules {
  /** What they send after the report, as a station in the US or Canada receives it. */
  fields: ExchField[];
  /** What you receive instead when you're outside the US and Canada (ARRL DX: power one way, state the other). */
  fieldsIfDx?: ExchField[];
  dupe: Scope;
  mults: Mult[];
  /** The multipliers when you're outside the US and Canada, when they differ (ARRL DX: states and provinces). */
  multsIfDx?: Mult[];
  /** No points: QSOs and multipliers are shown, not a score. */
  points?: Points;
  /** Minutes you must stay on a band (or band and mode) after changing (PRO contests: 5, or 1% of the score). */
  minOnBand?: { minutes: number; scope: 'band' | 'bandmode'; penalty: string };
  /** Single operators: at most this many hours on, in off times of at least `minOff` minutes. */
  opTime?: { hours: number; minOff: number };
  /** The score is an estimate (the sponsor's log check decides); a short note why. */
  approx?: string;
  /** In FT8/FT4: the RTTY Roundup message (RST + serial or state), or the grids of a normal QSO. Unset: not an FT8/FT4 contest. */
  ft8?: 'ru' | 'grid';
}

export const CA_PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
const OLD_PROV: Record<string, string> = { PQ: 'QC', NF: 'NL', LB: 'NL', YK: 'YT' };
const STATES = new Set([...US_STATES, 'DC']);
const PROVS = new Set(CA_PROVINCES);
/** ARRL and RAC sections (Field Day, Sweepstakes, ARRL 160). */
export const SECTIONS = new Set([
  'CT', 'EMA', 'ME', 'NH', 'RI', 'VT', 'WMA', 'ENY', 'NLI', 'NNJ', 'NNY', 'SNJ', 'WNY', 'DE', 'EPA', 'MDC', 'WPA',
  'AL', 'GA', 'KY', 'NC', 'NFL', 'PR', 'SC', 'SFL', 'TN', 'VA', 'VI', 'WCF', 'AR', 'LA', 'MS', 'NM', 'NTX', 'OK', 'STX', 'WTX',
  'EB', 'LAX', 'ORG', 'PAC', 'SB', 'SCV', 'SDG', 'SF', 'SJV', 'SV', 'AK', 'AZ', 'EWA', 'ID', 'MT', 'NV', 'OR', 'UT', 'WWA', 'WY',
  'MI', 'OH', 'WV', 'IL', 'IN', 'WI', 'CO', 'IA', 'KS', 'MN', 'MO', 'NE', 'ND', 'SD',
  'AB', 'BC', 'GH', 'MB', 'NB', 'NL', 'NS', 'ONE', 'ONN', 'ONS', 'PE', 'QC', 'SK', 'TER',
]);

const isState = (v: string) => STATES.has(v);
const isStateProv = (v: string) => STATES.has(v) || PROVS.has(OLD_PROV[v] ?? v);
/** The state or province a value names (old province codes mapped), or ''. */
export const stateProvOf = (v: string) => { const u = v.toUpperCase(); const p = OLD_PROV[u] ?? u; return STATES.has(p) || PROVS.has(p) ? p : ''; };

/** Why a received value doesn't fit its field ('' = fine). Empty optional fields are fine. */
export function checkField(f: ExchField, raw: string): string {
  const v = raw.trim().toUpperCase();
  if (!v) return f.optional ? '' : `${f.label} is missing`;
  switch (f.kind) {
    case 'nr': return /^\d{1,5}$/.test(v) ? '' : 'A serial number is digits only';
    case 'state': return isState(v) ? '' : `${v} isn't a US state`;
    case 'stateprov': return isStateProv(v) ? '' : `${v} isn't a US state or Canadian province`;
    case 'nrOrState': return /^\d{1,5}$/.test(v) || isStateProv(v) ? '' : 'A state, a province or a serial number';
    case 'stateOrZone': return isStateProv(v) || (/^\d{1,2}$/.test(v) && +v >= 1 && +v <= 40) ? '' : 'A state, a province or a CQ zone (1–40)';
    case 'grid': return /^[A-R]{2}\d{2}([A-X]{2})?$/.test(v) ? '' : `${v} isn't a grid square`;
    case 'zone': return /^\d{1,2}$/.test(v) && +v >= 1 && +v <= 40 ? '' : 'A CQ zone is 1–40';
    case 'itu': return (/^\d{1,2}$/.test(v) && +v >= 1 && +v <= 90) || /^[A-Z]{2,6}$/.test(v) ? '' : 'An ITU zone (1–90) or a society (ARRL, DARC…)';
    case 'name': return /^[A-Z][A-Z'-]{0,11}$/.test(v) ? '' : 'A name is letters';
    case 'power': return /^(\d{1,4}|K|KW|\d{1,2}K)$/.test(v) ? '' : 'Power: watts (100), or K / KW';
    case 'section': return SECTIONS.has(v) ? '' : `${v} isn't an ARRL or RAC section`;
    case 'sectionOrDx': return SECTIONS.has(v) || v === 'DX' ? '' : `${v} isn't an ARRL or RAC section (or DX)`;
    case 'fdclass': return /^\d{1,2}[A-F]$/.test(v) ? '' : 'A Field Day class: transmitters + A–F (3A, 1D)';
    case 'wfdclass': return /^\d{1,2}[HIOM]$/.test(v) ? '' : 'A Winter Field Day class: transmitters + H, I, O or M (1O)';
    case 'prec': return /^[QABUMS]$/.test(v) ? '' : 'Precedence: Q, A, B, U, M or S';
    case 'check': return /^\d{2}$/.test(v) ? '' : 'Check: two digits (the year first licensed)';
    case 'iota': return /^(AF|AN|AS|EU|NA|OC|SA)-?\d{3}$/.test(v) ? '' : 'An IOTA reference (EU-005)';
    case 'qth': return /^[A-Z0-9]{1,6}$/.test(v) ? '' : 'A state, province, county or country';
    case 'nrOrQth': return /^[A-Z0-9]{1,6}$/.test(v) ? '' : 'A member number, or a state, province or country';
    default: return '';
  }
}

const F = {
  nr: { kind: 'nr', label: 'Nr' }, stateprov: { kind: 'stateprov', label: 'State' }, grid: { kind: 'grid', label: 'Grid' },
  zone: { kind: 'zone', label: 'Zone' }, name: { kind: 'name', label: 'Name' }, power: { kind: 'power', label: 'Power' },
  section: { kind: 'section', label: 'Section' }, qth: { kind: 'qth', label: 'QTH' },
} satisfies Record<string, ExchField>;
const PRO_BAND = { minutes: 5, scope: 'band', penalty: '1% of the score each time' } as const;
const wpxBand = { kind: 'wpx', scope: 'band', label: 'Prefixes', notOwnDxcc: true } as const;

export const RULES: Record<string, ContestRules> = {
  'PRO-DIGI-CONTEST': { ft8: 'ru', fields: [F.nr], dupe: 'bandsubmode', mults: [{ ...wpxBand, scope: 'band' }], points: { t: 'dxcc', same: 1, other: 2 }, minOnBand: { ...PRO_BAND, scope: 'bandmode' } },
  'PRO-SSB-CONTEST': { fields: [F.nr], dupe: 'band', mults: [wpxBand], points: { t: 'dxcc', same: 1, other: 2 }, minOnBand: PRO_BAND },
  'PRO-CW-CONTEST': { fields: [F.nr], dupe: 'band', mults: [wpxBand], points: { t: 'dxcc', same: 1, other: 2 }, minOnBand: PRO_BAND },
  'ARRL-RTTY': { ft8: 'ru', fields: [{ kind: 'nrOrState', label: 'State / Nr' }], dupe: 'band',
    mults: [{ kind: 'stateprov', scope: 'once', label: 'States & provinces' }, { kind: 'dxccNotWVE', scope: 'once', label: 'Countries' }],
    points: { t: 'fixed', n: 1 }, opTime: { hours: 24, minOff: 30 } },
  'NAQP-CW': { fields: [F.name, { kind: 'qth', label: 'QTH', optional: true }], dupe: 'band',
    mults: [{ kind: 'stateprov', scope: 'band', label: 'States & provinces' }, { kind: 'naDxcc', scope: 'band', label: 'NA countries' }],
    points: { t: 'fixed', n: 1 }, opTime: { hours: 10, minOff: 30 } },
  'CQ-WPX-CW': { fields: [F.nr], dupe: 'band', mults: [{ kind: 'wpx', scope: 'once', label: 'Prefixes' }], points: { t: 'cqwpx' }, opTime: { hours: 36, minOff: 60 } },
  'CQ-WPX-RTTY': { fields: [F.nr], dupe: 'band', mults: [{ kind: 'wpx', scope: 'once', label: 'Prefixes' }], points: { t: 'cqwpx' }, opTime: { hours: 30, minOff: 60 },
    approx: 'WPX RTTY scores its points a little differently from CW and SSB' },
  'CQ-WW-CW': { fields: [F.zone], dupe: 'band', mults: [{ kind: 'zone', scope: 'band', label: 'Zones' }, { kind: 'dxcc', scope: 'band', label: 'Countries' }], points: { t: 'cqww' } },
  'CQ-WW-RTTY': { fields: [F.zone, { kind: 'qth', label: 'State', optional: true }], dupe: 'band',
    mults: [{ kind: 'zone', scope: 'band', label: 'Zones' }, { kind: 'dxcc', scope: 'band', label: 'Countries' }, { kind: 'stateprov', scope: 'band', label: 'States & provinces' }], points: { t: 'cqwwrtty' } },
  'ARRL-DX-CW': { fields: [F.power], fieldsIfDx: [F.stateprov], dupe: 'band', mults: [{ kind: 'dxccNotWVE', scope: 'band', label: 'Countries' }], multsIfDx: [{ kind: 'stateprov', scope: 'band', label: 'States & provinces' }], points: { t: 'fixed', n: 3 } },
  'CQ-160-CW': { fields: [{ kind: 'stateOrZone', label: 'State / Zone' }], dupe: 'once',
    mults: [{ kind: 'stateprov', scope: 'once', label: 'States & provinces' }, { kind: 'dxccNotWVE', scope: 'once', label: 'Countries' }], points: { t: 'cq160' },
    approx: 'maritime mobile and some DX points aren\'t counted here' },
  'ARRL-10': { fields: [{ kind: 'nrOrState', label: 'State / Nr' }], dupe: 'bandmode',
    mults: [{ kind: 'stateprov', scope: 'mode', label: 'States & provinces' }, { kind: 'dxccNotWVE', scope: 'mode', label: 'Countries' }],
    points: { t: 'bymode', cw: 4, ph: 2, dg: 4 }, approx: 'Mexican states and ITU regions aren\'t counted here' },
  'ARRL-160': { fields: [{ kind: 'sectionOrDx', label: 'Section', optional: true }], dupe: 'once',
    mults: [{ kind: 'section', scope: 'once', label: 'Sections' }, { kind: 'dxccNotWVE', scope: 'once', label: 'Countries' }], points: { t: 'arrl160' } },
  'ARRL-DIGI': { ft8: 'grid', fields: [F.grid], dupe: 'band', mults: [{ kind: 'grid4', scope: 'band', label: 'Grids' }] },
  'WW-DIGI': { ft8: 'grid', fields: [F.grid], dupe: 'band', mults: [{ kind: 'grid2', scope: 'band', label: 'Fields' }], points: { t: 'wwdigi' } },
  'FT4-FIELD-DAY': { ft8: 'grid', fields: [F.grid], dupe: 'band', mults: [], points: { t: 'distance', same: 10 }, approx: 'only your best 12 or 24 clock-hours count' },
  'ARRL-VHF-JAN': { ft8: 'grid', fields: [F.grid], dupe: 'band', mults: [{ kind: 'grid4', scope: 'band', label: 'Grids' }], points: { t: 'vhf' } },
  'CA-QSO-PARTY': { fields: [F.nr, { kind: 'qth', label: 'County / State' }], dupe: 'mode', mults: [{ kind: 'qth', scope: 'once', label: 'Counties / states' }],
    points: { t: 'bymode', cw: 3, ph: 2, dg: 3 } },
  'NA-SPRINT-CW': { fields: [F.nr, F.name, F.qth], dupe: 'band', mults: [{ kind: 'stateprov', scope: 'once', label: 'States & provinces' }, { kind: 'naDxcc', scope: 'once', label: 'NA countries' }],
    points: { t: 'fixed', n: 1 } },
  'DARC-WAEDC-CW': { fields: [F.nr], dupe: 'band', mults: [] },
  'RSGB-IOTA': { fields: [F.nr, { kind: 'iota', label: 'IOTA', optional: true }], dupe: 'bandmode', mults: [{ kind: 'iota', scope: 'bandmode', label: 'IOTA refs' }] },
  'ARRL-FD': { fields: [{ kind: 'fdclass', label: 'Class' }, F.section], dupe: 'bandmode', mults: [], points: { t: 'bymode', cw: 2, ph: 1, dg: 2 },
    approx: 'the power multiplier and bonus points come on top' },
  'WFD': { fields: [{ kind: 'wfdclass', label: 'Class' }, F.section], dupe: 'bandmode', mults: [{ kind: 'bandmode', scope: 'once', label: 'Band-modes' }],
    points: { t: 'bymode', cw: 2, ph: 1, dg: 2 }, approx: 'the power multiplier and bonus points come on top' },
  'ARRL-SS-CW': { fields: [F.nr, { kind: 'prec', label: 'Prec' }, { kind: 'check', label: 'Ck' }, F.section], dupe: 'once',
    mults: [{ kind: 'section', scope: 'once', label: 'Sections' }], points: { t: 'fixed', n: 2 } },
  'ARRL-RR-CW': { fields: [F.name, { kind: 'check', label: 'Year' }, F.qth], dupe: 'band', mults: [] },
  'CWOPS-CWT': { fields: [F.name, { kind: 'nrOrQth', label: 'Nr / QTH' }], dupe: 'band', mults: [{ kind: 'call', scope: 'once', label: 'Calls' }], points: { t: 'fixed', n: 1 } },
  'K1USN-SST': { fields: [F.name, F.qth], dupe: 'band', mults: [{ kind: 'stateprov', scope: 'once', label: 'States & provinces' }, { kind: 'dxccNotWVE', scope: 'once', label: 'Countries' }],
    points: { t: 'fixed', n: 1 } },
  'IARU-HF': { fields: [{ kind: 'itu', label: 'ITU / HQ' }], dupe: 'bandmode', mults: [{ kind: 'itu', scope: 'bandmode', label: 'Zones & HQs' }], points: { t: 'iaru' },
    approx: 'your ITU zone is worked out from your state' },
  '7QP': { fields: [F.qth], dupe: 'bandmode', mults: [{ kind: 'qth', scope: 'once', label: 'Counties / states' }] },
};
// The same rules under the other modes' names.
const same: Record<string, string> = {
  'NAQP-SSB': 'NAQP-CW', 'NAQP-RTTY': 'NAQP-CW', 'CQ-WPX-SSB': 'CQ-WPX-CW', 'CQ-WW-SSB': 'CQ-WW-CW', 'ARRL-DX-SSB': 'ARRL-DX-CW', 'CQ-160-SSB': 'CQ-160-CW',
  'ARRL-VHF-JUN': 'ARRL-VHF-JAN', 'ARRL-VHF-SEP': 'ARRL-VHF-JAN', 'DARC-WAEDC-SSB': 'DARC-WAEDC-CW', 'DARC-WAEDC-RTTY': 'DARC-WAEDC-CW', 'ARRL-SS-SSB': 'ARRL-SS-CW',
  'ARRL-RR-SSB': 'ARRL-RR-CW', 'ARRL-RR-RTTY': 'ARRL-RR-CW', 'AZ-QSO-PARTY': '7QP', 'FL-QSO-PARTY': '7QP', 'NEQP': '7QP', 'TX-QSO-PARTY': '7QP',
};
for (const [k, v] of Object.entries(same)) RULES[k] = RULES[v];

/** A contest's rules; for one without its own, fields from its Cabrillo exchange ({SERIAL} {STATE} {GRID}…), dupes per band and mode, no score. */
export function rulesFor(contestId: string, sentTemplate = ''): ContestRules {
  const r = RULES[contestId.toUpperCase()];
  if (r) return r;
  const fields: ExchField[] = [];
  for (const tok of sentTemplate.toUpperCase().match(/\{(\w+)\}/g) ?? []) {
    const k = tok.slice(1, -1);
    fields.push(k === 'NR' || k === 'SERIAL' ? F.nr : k === 'STATE' ? { kind: 'qth', label: 'State' } : k === 'GRID' || k === 'MYGRID' ? F.grid
      : k === 'NAME' || k === 'MYNAME' ? F.name : k === 'CQZ' ? F.zone : { kind: 'any', label: 'Exch' });
  }
  return { fields: fields.length ? fields : [{ kind: 'any', label: 'Rcvd', optional: true }], dupe: 'bandmode', mults: [] };
}
/** The fields you receive: the DX list when you're outside the US and Canada (no state or province set). */
export const fieldsFor = (r: ContestRules, myState: string) => (r.fieldsIfDx && !stateProvOf(myState) ? r.fieldsIfDx : r.fields);
export const multsFor = (r: ContestRules, myState: string) => (r.multsIfDx && !stateProvOf(myState) ? r.multsIfDx : r.mults);
