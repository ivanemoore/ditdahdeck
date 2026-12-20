// Contests: the usual dates of the big ones (from their rules), the live WA7BNM Contest Calendar feed when
// online, the QSOs you made in each, and a Cabrillo / ADIF log for the entry. No DOM here.
import { modeClassOf } from './awards';
import type { Qso } from './log/qso';

export type CMode = 'CW' | 'PH' | 'RY' | 'DG' | 'MIXED';
export interface ContestDef {
  key: string;          // Cabrillo CONTEST: value
  name: string;
  mode: CMode;
  url: string;
  exch: string;         // what's exchanged
  /** Yearly: n-th full weekend (Saturday + Sunday in the month), -1 = last. */
  month?: number; nth?: number; dayOffset?: number; hour?: number; hours?: number;
  /** Weekly sessions: [UTC weekday 0=Sun, hour, minute, minutes]. */
  weekly?: [number, number, number, number][];
  /** Months the weekend repeats in (yearly rule applied to each). */
  months?: number[];
  event?: boolean;      // an operating event rather than a scored contest
}
export interface ContestRun { def: ContestDef | null; name: string; start: Date; end: Date; url: string; mode?: CMode; source: 'rules' | 'calendar' }

export const CONTESTS: ContestDef[] = [
  { key: 'ARRL-RTTY', name: 'ARRL RTTY Roundup', mode: 'RY', month: 1, nth: 1, dayOffset: 0, hour: 18, hours: 24, url: 'https://www.arrl.org/rtty-roundup', exch: 'RST + state/province (DX: serial)' },
  { key: 'NAQP-CW', name: 'North American QSO Party, CW', mode: 'CW', month: 1, nth: 2, dayOffset: 0, hour: 18, hours: 12, url: 'https://ncjweb.com/naqp/', exch: 'Name + state/province' },
  { key: 'NAQP-CW', name: 'North American QSO Party, CW', mode: 'CW', month: 8, nth: 1, dayOffset: 0, hour: 18, hours: 12, url: 'https://ncjweb.com/naqp/', exch: 'Name + state/province' },
  { key: 'NAQP-SSB', name: 'North American QSO Party, SSB', mode: 'PH', months: [1, 8], nth: 3, dayOffset: 0, hour: 18, hours: 12, url: 'https://ncjweb.com/naqp/', exch: 'Name + state/province' },
  { key: 'WFD', name: 'Winter Field Day', mode: 'MIXED', month: 1, nth: -1, dayOffset: 0, hour: 19, hours: 24, url: 'https://winterfieldday.org/', exch: 'Category + ARRL section' },
  { key: 'ARRL-DX-CW', name: 'ARRL International DX Contest, CW', mode: 'CW', month: 2, nth: 3, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.arrl.org/arrl-dx', exch: 'RST + state (DX: power)' },
  { key: 'ARRL-DX-SSB', name: 'ARRL International DX Contest, SSB', mode: 'PH', month: 3, nth: 1, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.arrl.org/arrl-dx', exch: 'RS + state (DX: power)' },
  { key: 'CQ-WPX-SSB', name: 'CQ WW WPX Contest, SSB', mode: 'PH', month: 3, nth: -1, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.cqwpx.com/', exch: 'RS + serial number' },
  { key: 'CQ-WPX-CW', name: 'CQ WW WPX Contest, CW', mode: 'CW', month: 5, nth: -1, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.cqwpx.com/', exch: 'RST + serial number' },
  { key: 'ARRL-FD', name: 'ARRL Field Day', mode: 'MIXED', month: 6, nth: 4, dayOffset: 0, hour: 18, hours: 27, url: 'https://www.arrl.org/field-day', exch: 'Class + ARRL section' },
  { key: 'IARU-HF', name: 'IARU HF World Championship', mode: 'MIXED', month: 7, nth: 2, dayOffset: 0, hour: 12, hours: 24, url: 'https://www.arrl.org/iaru-hf-championship', exch: 'RST + ITU zone' },
  { key: 'CQ-WW-RTTY', name: 'CQ WW RTTY DX Contest', mode: 'RY', month: 9, nth: -1, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.cqwwrtty.com/', exch: 'RST + CQ zone (+ state/province)' },
  { key: 'CQ-WW-SSB', name: 'CQ WW DX Contest, SSB', mode: 'PH', month: 10, nth: -1, dayOffset: 0, hour: 0, hours: 48, url: 'https://cqww.com/', exch: 'RS + CQ zone' },
  { key: 'ARRL-SS-CW', name: 'ARRL November Sweepstakes, CW', mode: 'CW', month: 11, nth: 1, dayOffset: 0, hour: 21, hours: 30, url: 'https://www.arrl.org/sweepstakes', exch: 'Serial, precedence, call, check, section' },
  { key: 'ARRL-SS-SSB', name: 'ARRL November Sweepstakes, SSB', mode: 'PH', month: 11, nth: 3, dayOffset: 0, hour: 21, hours: 30, url: 'https://www.arrl.org/sweepstakes', exch: 'Serial, precedence, call, check, section' },
  { key: 'CQ-WW-CW', name: 'CQ WW DX Contest, CW', mode: 'CW', month: 11, nth: -1, dayOffset: 0, hour: 0, hours: 48, url: 'https://cqww.com/', exch: 'RST + CQ zone' },
  { key: 'ARRL-160', name: 'ARRL 160-Meter Contest', mode: 'CW', month: 12, nth: 1, dayOffset: -1, hour: 22, hours: 42, url: 'https://www.arrl.org/160-meter', exch: 'RST + ARRL section (DX: RST)' },
  { key: 'ARRL-10', name: 'ARRL 10-Meter Contest', mode: 'MIXED', month: 12, nth: 2, dayOffset: 0, hour: 0, hours: 48, url: 'https://www.arrl.org/10-meter', exch: 'RST + state/province (DX: serial)' },
  { key: 'POTA-SYP', name: 'POTA Support Your Parks Weekend', mode: 'MIXED', months: [1, 4, 7, 10], nth: 3, dayOffset: 0, hour: 0, hours: 48, url: 'https://docs.pota.app/', exch: 'Park reference', event: true },
  { key: 'CWOPS-CWT', name: 'CWops Mini-CWT Test', mode: 'CW', weekly: [[3, 13, 0, 60], [3, 19, 0, 60], [4, 3, 0, 60], [4, 7, 0, 60]], url: 'https://cwops.org/cwops-tests/', exch: 'Name + member number (or state)' },
  { key: 'K1USN-SST', name: 'K1USN Slow Speed CW Test', mode: 'CW', weekly: [[5, 20, 0, 60], [1, 0, 0, 60]], url: 'https://www.k1usn.com/sst.html', exch: 'Name + state' },
];

/** Saturday of the n-th full weekend (Saturday and Sunday both in the month), -1 = last. */
export function fullWeekendSaturday(year: number, month: number, nth: number): Date {
  const sats: Date[] = [];
  for (let d = 1; d <= 31; d++) {
    const t = new Date(Date.UTC(year, month - 1, d));
    if (t.getUTCMonth() !== month - 1) break;
    const sun = new Date(t.getTime() + 86_400_000);
    if (t.getUTCDay() === 6 && sun.getUTCMonth() === month - 1) sats.push(t);
  }
  return nth < 0 ? sats[sats.length + nth] : sats[nth - 1];
}

/** The year's run(s) of a yearly contest. */
export function yearlyRuns(c: ContestDef, year: number): ContestRun[] {
  if (c.weekly) return [];
  return (c.months ?? [c.month!]).map((m) => {
    const sat = fullWeekendSaturday(year, m, c.nth!);
    const start = new Date(sat.getTime() + (c.dayOffset ?? 0) * 86_400_000 + (c.hour ?? 0) * 3_600_000);
    return { def: c, name: c.name, start, end: new Date(start.getTime() + (c.hours ?? 24) * 3_600_000), url: c.url, mode: c.mode, source: 'rules' as const };
  });
}
/** Next (or current) session of a weekly contest at or after `from`. */
export function nextWeekly(c: ContestDef, from: Date): ContestRun | null {
  if (!c.weekly) return null;
  let best: ContestRun | null = null;
  for (const [dow, h, mi, mins] of c.weekly) {
    const t = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), h, mi));
    t.setUTCDate(t.getUTCDate() + ((dow - t.getUTCDay() + 7) % 7));
    if (t.getTime() + mins * 60_000 <= from.getTime()) t.setUTCDate(t.getUTCDate() + 7);
    const run = { def: c, name: c.name, start: t, end: new Date(t.getTime() + mins * 60_000), url: c.url, mode: c.mode, source: 'rules' as const };
    if (!best || run.start < best.start) best = run;
  }
  return best;
}

/** Contest runs from the rules that overlap [from, to]; weekly series show their next session only. */
export function runsBetween(from: Date, to: Date, list = CONTESTS): ContestRun[] {
  const out: ContestRun[] = [];
  for (const c of list) {
    if (c.weekly) { const r = nextWeekly(c, from); if (r && r.start <= to) out.push(r); continue; }
    for (let y = from.getUTCFullYear() - 1; y <= to.getUTCFullYear(); y++) for (const r of yearlyRuns(c, y)) if (r.end >= from && r.start <= to) out.push(r);
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Parses the WA7BNM RSS feed ("1400Z, Dec 19 to 1400Z, Dec 20", "1800Z-2359Z, Dec 20", several joined with "and"). */
export function parseCalendarRss(xml: string, now = new Date()): ContestRun[] {
  const out: ContestRun[] = [];
  const tag = (s: string, t: string) => (s.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`, 'i'))?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
  const yearFor = (mon: number) => { const y = now.getUTCFullYear(); const diff = mon - now.getUTCMonth(); return diff < -6 ? y + 1 : diff > 6 ? y - 1 : y; };
  const at = (hhmm: string, mon: string, day: string) => {
    const m = MON.indexOf(mon.slice(0, 3).toLowerCase());
    if (m < 0) return null;
    return new Date(Date.UTC(yearFor(m), m, Number(day), Number(hhmm.slice(0, 2)), Number(hhmm.slice(2, 4))));
  };
  for (const item of xml.split(/<item>/i).slice(1)) {
    const name = tag(item, 'title'), url = tag(item, 'link'), desc = tag(item, 'description').replace(/\([^)]*\)/g, ' ');
    let first: Date | null = null, last: Date | null = null;
    for (const seg of desc.split(/\band\b/i)) {
      let m = seg.match(/(\d{4})Z\s*,\s*([A-Za-z]{3})\w*\s+(\d{1,2})\s+to\s+(\d{4})Z,\s*([A-Za-z]{3})\w*\s+(\d{1,2})/);
      let s: Date | null = null, e: Date | null = null;
      if (m) { s = at(m[1], m[2], m[3]); e = at(m[4], m[5], m[6]); }
      else if ((m = seg.match(/(\d{4})Z\s*-\s*(\d{4})Z\s*,\s*([A-Za-z]{3})\w*\s+(\d{1,2})/))) {
        s = at(m[1], m[3], m[4]); e = at(m[2], m[3], m[4]);
        if (s && e && e <= s) e = new Date(e.getTime() + 86_400_000);
      }
      if (!s || !e) continue;
      if (e.getUTCMinutes() === 59) e = new Date(e.getTime() + 60_000); // 2359Z means to the end of the day
      if (e < s) e = new Date(e.getTime() + 365 * 86_400_000);
      if (!first || s < first) first = s;
      if (!last || e > last) last = e;
    }
    if (name && first && last) out.push({ def: matchDef(name), name, start: first, end: last, url, source: 'calendar' });
  }
  return out;
}
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['contest', 'the', 'of', 'qso', 'test'].includes(w));
/** The built-in contest a calendar entry is (for its mode, exchange and history). */
export function matchDef(name: string): ContestDef | null {
  const w = new Set(words(name));
  let best: ContestDef | null = null, score = 0;
  for (const c of CONTESTS) {
    const cw = words(c.name);
    const hit = cw.filter((x) => w.has(x)).length;
    const modeOk = !/\b(cw|ssb|phone|rtty)\b/i.test(name) || (c.mode === 'CW') === /\bcw\b/i.test(name);
    if (modeOk && hit >= Math.min(3, cw.length) && hit > score) { best = c; score = hit; }
  }
  return best;
}
/** Live calendar entries plus rule-based ones it doesn't already list. */
export function mergeRuns(live: ContestRun[], rules: ContestRun[]): ContestRun[] {
  const out = [...live];
  for (const r of rules) {
    if (!live.some((l) => l.def?.key === r.def?.key && l.start < r.end && l.end > r.start)) out.push(r);
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

const cabMode = (m: string): 'CW' | 'PH' | 'RY' | 'DG' | 'FM' => (m === 'CW' ? 'CW' : m === 'RTTY' ? 'RY' : m === 'FM' ? 'FM' : modeClassOf(m) === 'PHONE' ? 'PH' : 'DG');
/** QSOs made during a run (and in its mode, when the contest is single-mode). */
export function runQsos(run: ContestRun, list: Qso[]): Qso[] {
  const s = run.start.toISOString(), e = run.end.toISOString();
  const m = run.mode ?? run.def?.mode;
  return list.filter((q) => q.timeOn >= s && q.timeOn < e && (!m || m === 'MIXED' || m === 'DG' || cabMode(q.mode) === m || (m === 'RY' && cabMode(q.mode) === 'DG')))
    .sort((a, b) => a.timeOn.localeCompare(b.timeOn));
}

export interface CabrilloOpts { call: string; contest: string; sentExch: string; power: 'HIGH' | 'LOW' | 'QRP'; operator: string; grid?: string; name?: string; version: string; mode: CMode }
/** Cabrillo 3.0 log. The received exchange is the QSO's report plus its notes (or their state). */
export function cabrillo(list: Qso[], o: CabrilloOpts): string {
  const pad = (s: string, n: number) => s.padEnd(n);
  const lines = [
    'START-OF-LOG: 3.0', `CONTEST: ${o.contest}`, `CALLSIGN: ${o.call}`, 'CATEGORY-OPERATOR: SINGLE-OP', 'CATEGORY-ASSISTED: NON-ASSISTED',
    'CATEGORY-BAND: ALL', `CATEGORY-MODE: ${o.mode === 'MIXED' ? 'MIXED' : o.mode === 'PH' ? 'SSB' : o.mode === 'RY' ? 'RTTY' : o.mode === 'DG' ? 'DIGI' : 'CW'}`,
    `CATEGORY-POWER: ${o.power}`, 'CATEGORY-STATION: FIXED', 'CATEGORY-TRANSMITTER: ONE', `CLAIMED-SCORE: ${list.length}`,
    ...(o.grid ? [`GRID-LOCATOR: ${o.grid.slice(0, 4).toUpperCase()}`] : []), ...(o.name ? [`NAME: ${o.name}`] : []),
    `OPERATORS: ${o.operator || o.call}`, `CREATED-BY: DitDahDeck ${o.version}`,
  ];
  for (const q of list) {
    const khz = Math.round(q.freqHz / 1000);
    const t = q.timeOn;
    const rcvd = [q.rstRcvd, q.comment?.trim() || q.state || ''].filter(Boolean).join(' ');
    lines.push(`QSO: ${pad(String(khz), 5)} ${cabMode(q.mode)} ${t.slice(0, 10)} ${t.slice(11, 13)}${t.slice(14, 16)} ${pad(o.call, 13)} ${pad(o.sentExch.replace(/\{RST\}/g, q.rstSent), 14)} ${pad(q.call, 13)} ${rcvd}`.trimEnd());
  }
  lines.push('END-OF-LOG:');
  return lines.join('\r\n') + '\r\n';
}
