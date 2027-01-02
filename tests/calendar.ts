// Calendar: contest dates from their rules, your Events merged in, and the Cabrillo writer.
import { CAL_DEFS, entriesBetween, fullWeekendSaturday, inMyEvents, nthWeekday, runsOf } from '../src/calendar';
import { cabCategory, cabrillo } from '../src/cabrillo';
import { cqZoneOfState } from '../src/calendar';
import { EVENT_TEMPLATES, newEvent } from '../src/events';
import type { Qso } from '../src/log/qso';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const iso = (d: Date) => d.toISOString().slice(0, 16);
const Y0 = new Date('2026-12-01T00:00:00Z'), Y1 = new Date('2027-12-01T00:00:00Z');
const first = (id: string) => { const d = CAL_DEFS.find((x) => x.id === id); if (!d) throw new Error(id); return runsOf(d, Y0, Y1).map((r) => iso(r.start)); };

ok(fullWeekendSaturday(2026, 11, -1).toISOString().slice(0, 10) === '2026-11-28', 'last full weekend of Nov 2026');
ok(nthWeekday(2027, 10, 6, 2).toISOString().slice(0, 10) === '2027-10-09', '2nd Saturday of Oct 2027');
ok(new Set(CAL_DEFS.map((d) => d.id)).size === CAL_DEFS.length, 'ids are unique');
ok(CAL_DEFS.every((d) => d.url.startsWith('https://') && d.exchange.length && d.register && d.log && d.submit), 'every entry has a link, exchange, sign-up, logging and log submission');

// Known dates for Dec 2026 – Nov 2027 (from the sponsors' calendars)
const want: [string, string][] = [
  ['arrl-160', '2026-12-04T22:00'], ['arrl-10', '2026-12-12T00:00'], ['rr-cw', '2026-12-20T18:00'],
  ['rtty-ru', '2027-01-02T18:00'], ['kids-jan', '2027-01-02T18:00'], ['naqp-cw-1', '2027-01-09T18:00'], ['naqp-ssb-1', '2027-01-16T18:00'],
  ['vhf-jan', '2027-01-16T19:00'], ['wfd', '2027-01-23T16:00'], ['cq160-cw', '2027-01-29T22:00'],
  ['na-sprint-cw', '2027-02-07T00:00'], ['wpx-rtty', '2027-02-13T00:00'], ['arrl-dx-cw', '2027-02-20T00:00'], ['naqp-rtty-2', '2027-02-27T18:00'], ['cq160-ssb', '2027-02-26T22:00'],
  ['arrl-dx-ssb', '2027-03-06T00:00'], ['wpx-ssb', '2027-03-27T00:00'], ['rr-ssb', '2027-04-18T18:00'], ['fqp', '2027-04-24T16:00'],
  ['7qp', '2027-05-01T13:00'], ['neqp', '2027-05-01T20:00'], ['wpx-cw', '2027-05-29T00:00'],
  ['arrl-digi', '2027-06-05T18:00'], ['vhf-jun', '2027-06-12T18:00'], ['kids-jun', '2027-06-19T18:00'], ['fd', '2027-06-26T18:00'],
  ['iaru-hf', '2027-07-10T12:00'], ['naqp-rtty-7', '2027-07-17T18:00'], ['iota', '2027-07-24T12:00'],
  ['naqp-cw-8', '2027-08-07T18:00'], ['wae-cw', '2027-08-14T00:00'], ['naqp-ssb-8', '2027-08-21T18:00'], ['rr-rtty', '2027-08-22T18:00'], ['wwdigi', '2027-08-28T12:00'],
  ['vhf-sep', '2027-09-11T18:00'], ['wae-ssb', '2027-09-11T00:00'], ['txqp', '2027-09-18T14:00'], ['cqww-rtty', '2027-09-25T00:00'],
  ['cqp', '2027-10-02T16:00'], ['azqp', '2027-10-09T15:00'], ['cqww-ssb', '2027-10-30T00:00'],
  ['ss-cw', '2027-11-06T21:00'], ['wae-rtty', '2027-11-13T00:00'], ['ss-ssb', '2027-11-20T21:00'], ['cqww-cw', '2027-11-27T00:00'],
];
for (const [id, t] of want) { const got = first(id); ok(got.includes(t), `${id} ${t} (got ${got.join(', ')})`); }
ok(first('na-sprint-cw').includes('2027-09-12T00:00'), 'NA Sprint September: Sunday 12 Sep 0000Z');
ok(first('pota-syp').includes('2027-01-16T00:00') && first('pota-syp').includes('2027-04-17T00:00'), 'POTA Support Your Parks: 3rd full weekends');
ok(first('w7p').includes('2027-02-13T00:00') && runsOf(CAL_DEFS.find((x) => x.id === 'w7p')!, new Date('2030-01-01T00:00:00Z'), new Date('2031-01-01T00:00:00Z'))[0]?.end.toISOString() === '2030-02-25T00:00:00.000Z', 'W7P Pluto: listed dates, 9 days (2030: 16–24 Feb)');
// PRO Radio Contest Club: PDC third full weekend of January, PSC first of November, PCC first of December; 12:00 UTC, 24 h.
for (const [id, want] of [['pdc', '2027-01-16T12:00'], ['psc', '2027-11-06T12:00'], ['pcc', '2027-12-04T12:00']] as const) {
  const r = runsOf(CAL_DEFS.find((x) => x.id === id)!, new Date('2027-01-01T00:00:00Z'), new Date('2028-01-01T00:00:00Z'));
  ok(r.length === 1 && iso(r[0].start) === want && r[0].end.getTime() - r[0].start.getTime() === 24 * 3600_000, `${id.toUpperCase()} 2027: ${want}Z for 24 hours (${r.map((x) => iso(x.start)).join(', ')})`);
}
// FT4 Field Day (ft4fd.com/rules): first full weekend of Jan, Jul, Oct and the last of Apr, Saturday 12:00 UTC, 24 h.
{ const runs = runsOf(CAL_DEFS.find((x) => x.id === 'ft4fd')!, Y0, Y1);
  ok(runs.map((r) => iso(r.start)).join(' ') === '2027-01-02T12:00 2027-04-24T12:00 2027-07-03T12:00 2027-10-02T12:00' && runs.every((r) => r.end.getTime() - r.start.getTime() === 24 * 3600_000),
    `FT4 Field Day 2027: 2 Jan, 24 Apr, 3 Jul, 2 Oct, 24 hours from 12:00 UTC (${runs.map((r) => iso(r.start)).join(', ')})`); }
{ const r = runsOf(CAL_DEFS.find((x) => x.id === 'rt66')!, Y0, Y1)[0]; ok(iso(r.start) === '2027-09-11T00:01' && r.end.toISOString() === '2027-09-20T00:00:00.000Z', `Route 66: 0001Z Sep 11 – 2359Z Sep 19 (${iso(r.start)} – ${iso(r.end)})`); }
// weekly and monthly
const wk = entriesBetween(new Date('2026-12-21T00:00:00Z'), new Date('2026-12-28T00:00:00Z')).filter((e) => e.def?.id === 'cwt').map((e) => iso(e.start));
ok(wk.length === 4 && wk.includes('2026-12-23T13:00') && wk.includes('2026-12-24T07:00'), `CWT four sessions a week (${wk.join(' ')})`);
ok(first('skcc-sprint').includes('2026-12-23T00:00') && first('skcc-sprint').includes('2027-01-27T00:00'), 'SKCC Sprint: 4th Wednesday');
ok(first('skcc-wes').includes('2026-12-12T12:00') && first('skcc-wes').includes('2027-01-09T12:00'), 'SKCC Weekend Sprintathon: 2nd full weekend');
// your Events replace the built-in one they came from
const t13 = EVENT_TEMPLATES.find((t) => t.name === '13 Colonies')!;
const ev = newEvent({ ...t13, start: '2027-07-01', end: '2027-07-06' });
const jul = (evs = [ev]) => entriesBetween(new Date('2027-07-01T00:00:00Z'), new Date('2027-07-08T00:00:00Z'), evs).filter((e) => /13 Colonies/.test(e.name));
ok(jul([]).length === 1 && jul([])[0].kind === 'event', 'built-in 13 Colonies on the calendar');
ok(jul().length === 1 && jul()[0].kind === 'mine' && jul()[0].def?.id === '13col', 'with your Event added it shows once, with the details');
ok(inMyEvents(jul([])[0], [ev]) && !inMyEvents(jul([])[0], []), 'knows when it is already in your Events');
ok(CAL_DEFS.filter((d) => d.template).every((d) => EVENT_TEMPLATES.some((t) => t.name === d.template)), 'every event template exists');

// a series: each event is added on its own (its station, its dates), and progress counts a station only in its window
import { eventFromRun, seriesProgress, splitSeriesEvents } from '../src/calendar';
const k4bRun = runsOf(CAL_DEFS.find((x) => x.id === 'cc-k4b')!, Y0, Y1)[0];
const k4b = eventFromRun(k4bRun)!;
ok(k4b.start === '2027-02-26' && k4b.end === '2027-02-28' && k4b.calls.join() === 'K4B' && k4b.alert, `K4B event: only K4B, Feb 26–28 (${k4b.start}–${k4b.end} ${k4b.calls})`);
const feb = (evs: ReturnType<typeof newEvent>[]) => entriesBetween(new Date('2027-02-20T00:00:00Z'), new Date('2027-03-05T00:00:00Z'), evs).filter((e) => /K4B/.test(e.name));
const mineK4b = newEvent(k4b);
ok(feb([mineK4b]).length === 1 && feb([mineK4b])[0].kind === 'mine' && inMyEvents(k4bRun, [mineK4b]), 'added K4B shows once and is known to be in your Events');
const sp = seriesProgress(CAL_DEFS.find((x) => x.id === 'cc-k4b')!, 2027, [
  { id: 'a', call: 'K4B', timeOn: '2027-02-27T15:00:00Z', freqHz: 14250000, mode: 'SSB', rstSent: '59', rstRcvd: '59' } as Qso,
  { id: 'b', call: 'K4C', timeOn: '2027-02-27T15:00:00Z', freqHz: 14250000, mode: 'SSB', rstSent: '59', rstRcvd: '59' } as Qso])!;
ok(sp.runs.length === 7 && sp.worked.length === 1 && sp.worked[0].def?.id === 'cc-k4b', 'series progress: K4B in its window counts, K4C outside its window does not');
const old = [newEvent({ name: 'Chasing Cornwallis Challenge', emoji: '🎖️', start: '2027-01-01', end: '2027-12-31', calls: ['K4C', 'K4B', 'K4G', 'K4A', 'K4N', 'K4M', 'K4Y'], bonus: [], goal: 5, enabled: true, alert: true, note: '' })];
const split = splitSeriesEvents(old)!;
ok(split.length === 7 && split.every((e) => e.calls.length === 1) && split.find((e) => e.calls[0] === 'K4Y')?.start === '2027-10-16', 'the year-long event from 0.47.1 is split into one per station');
ok(first('cc-k4a').includes('2027-06-25T00:00') && runsOf(CAL_DEFS.find((x) => x.id === 'cc-k4a')!, Y0, Y1)[0].end.toISOString() === '2027-07-11T00:00:00.000Z', 'K4A: Jun 25 – Jul 10');
// Cabrillo: an ARRL RTTY Roundup log from Arizona
import { contestQsos } from '../src/calendar';
const ru = runsOf(CAL_DEFS.find((x) => x.id === 'rtty-ru')!, Y0, Y1)[0];
const mk = (call: string, t: string, mode: string, extra: Partial<Qso> = {}) => ({ id: call + t, call, timeOn: t, freqHz: 14085000, mode, rstSent: '599', rstRcvd: '599', myCall: 'K7STY', ...extra }) as Qso;
const ruLog = [mk('W1AW', '2027-01-02T18:05:00Z', 'RTTY', { state: 'CT' }), mk('DL1ABC', '2027-01-02T18:07:30Z', 'RTTY', { srx: '012' }),
  mk('K1ABC', '2027-01-02T19:00:00Z', 'FT8', { state: 'ma', rstSent: '559', rstRcvd: '-07', freqHz: 7074000 }), mk('N0CALL', '2027-01-02T19:30:00Z', 'CW', { state: 'MN' }),
  mk('VE3XYZ', '2027-01-04T01:00:00Z', 'RTTY', { state: 'ON' })];
const counted = contestQsos(ru, ruLog);
ok(counted.map((q) => q.call).join() === 'W1AW,DL1ABC,K1ABC', `RTTY Roundup counts RTTY and FT8 inside its window, not CW or after it (${counted.map((q) => q.call)})`);
const cab = cabrillo(counted, { call: 'K7STY', contest: 'ARRL-RTTY', sentExch: 'AZ', location: 'AZ', operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: cabCategory(counted), station: 'FIXED', version: '1', name: 'Ivan Moore', email: 'k7sty@example.com', grid: 'DM43cf' });
const L = cab.split('\r\n');
ok(L[0] === 'START-OF-LOG: 3.0' && L.includes('CONTEST: ARRL-RTTY') && L.includes('CALLSIGN: K7STY') && L.includes('LOCATION: AZ') && L.includes('CATEGORY-MODE: MIXED') && L.includes('CATEGORY-POWER: LOW') && L.includes('GRID-LOCATOR: DM43') && L.includes('NAME: Ivan Moore') && L.includes('EMAIL: k7sty@example.com') && L.at(-2) === 'END-OF-LOG:', 'Cabrillo header');
ok(L.includes('QSO: 14085 RY 2027-01-02 1805 K7STY         599 AZ     W1AW          599 CT'), `RTTY line: ${L.find((l) => l.includes('W1AW'))}`);
ok(L.includes('QSO: 14085 RY 2027-01-02 1807 K7STY         599 AZ     DL1ABC        599 012'), 'DX station: their serial');
ok(L.includes('QSO: 7074  DG 2027-01-02 1900 K7STY         559 AZ     K1ABC         599 MA'), `FT8 line, a dB report written as 599: ${L.find((l) => l.includes('K1ABC'))}`);
const dx = cabrillo(counted.slice(0, 2), { call: 'DL9ZZ', contest: 'ARRL-RTTY', sentExch: '{SERIAL}', operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'RTTY', station: 'FIXED', version: '1' });
ok(/DL9ZZ +599 001 +W1AW/.test(dx) && /DL9ZZ +599 002 +DL1ABC/.test(dx), 'serial numbers in time order');
{ const ft4 = cabrillo([mk('N0XYZ', '2027-01-02T12:05:00Z', 'FT4', { rstSent: '-10', rstRcvd: '-07', grid: 'EN34', freqHz: 14_080_000 })], { call: 'K7STY', contest: 'FT4-FIELD-DAY', sentExch: 'DM43', operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'DIGI', station: 'PORTABLE', version: '1', grid: 'DM43gl', dbRst: true, rcvdGrid: true });
  ok(/CONTEST: FT4-FIELD-DAY/.test(ft4) && /QSO:\s+14080 DG 2027-01-02 1205 K7STY\s+-10\s+DM43\s+N0XYZ\s+-07\s+EN34/.test(ft4), 'FT4 Field Day Cabrillo: contest name and a DG line with the dB report + grid both ways'); }
{ const d = cabrillo([mk('N0XYZ', '2027-06-05T18:05:00Z', 'FT8', { rstSent: '-3', rstRcvd: '+5', grid: 'fn31pr' })], { call: 'K7STY', contest: 'ARRL-DIGI', sentExch: 'DM43', noRst: true, rcvdGrid: true, operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'DIGI', station: 'FIXED', version: '1' });
  ok(/K7STY\s+DM43\s+N0XYZ\s+FN31\s*$/m.test(d), 'Grid contests: the logged grid is the received exchange when the exchange field is empty'); }
{ const d = cabrillo([mk('N0XYZ', '2027-01-02T12:05:00Z', 'FT4', { rstSent: '-3', rstRcvd: '+5', grid: 'EN34' })], { call: 'K7STY', contest: 'FT4-FIELD-DAY', sentExch: 'DM43', dbRst: true, rcvdGrid: true, operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'DIGI', station: 'FIXED', version: '1' });
  ok(/K7STY\s+-03\s+DM43\s+N0XYZ\s+\+05\s+EN34/.test(d), 'dB reports are written as -03 / +05 when the contest keeps them'); }
{ const d = CAL_DEFS.find((x) => x.id === 'pdc')!;
  const log = cabrillo([mk('N0XYZ', '2027-01-16T12:05:00Z', 'PSK63', { stx: '001', srx: '014' }), mk('N0ABC', '2027-01-16T12:15:00Z', 'FT4', { stx: '002', srx: '007', rstSent: '-05' }), mk('N0DEF', '2027-01-16T12:25:00Z', 'RTTY', { stx: '003', srx: '031' }), mk('N0GHI', '2027-01-16T12:35:00Z', 'PSK', { submode: 'PSK63', stx: '004', srx: '002' })],
    { call: 'K7STY', contest: d.cabrillo!, sentExch: d.cab!.sent!, qsoModes: d.cab!.qsoModes, operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'MIXED', station: 'FIXED', version: '1' });
  const modes = log.split('\r\n').filter((l) => l.startsWith('QSO:')).map((l) => l.split(/\s+/)[2]);
  ok(modes.join(' ') === 'PK FT4 RY PK' && /K7STY\s+599 001\s+N0XYZ\s+599 014/.test(log) && /599 002\s+N0ABC/.test(log), `PRO DIGI Cabrillo: PK, FT4 and RY mode codes, RST + serial (${modes.join(' ')})`); }
const naqp = cabrillo([mk('W1AW', '2027-01-09T18:05:00Z', 'CW', { srx: 'JOE CT' })], { call: 'K7STY', contest: 'NAQP-CW', sentExch: 'IVAN AZ', noRst: true, operator: 'SINGLE-OP', assisted: 'NON-ASSISTED', power: 'LOW', mode: 'CW', station: 'FIXED', version: '1' });
ok(naqp.includes('QSO: 14085 CW 2027-01-09 1805 K7STY         IVAN AZ    W1AW          JOE CT'), 'no-report exchanges (NAQP)');
ok(cqZoneOfState('AZ') === '3' && cqZoneOfState('TX') === '4' && cqZoneOfState('NY') === '5', 'CQ zones by state');
console.log(failed ? `${failed} FAILED` : 'All calendar tests passed');
process.exit(failed ? 1 : 0);
