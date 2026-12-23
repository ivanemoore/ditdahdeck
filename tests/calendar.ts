// Calendar: contest dates from their rules, your Events merged in, and the Cabrillo writer.
import { CAL_DEFS, entriesBetween, fullWeekendSaturday, inMyEvents, nthWeekday, runsOf } from '../src/calendar';
import { cabrillo } from '../src/cabrillo';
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

// a year-long challenge keeps its separate events, linked to your Event
const tcc = EVENT_TEMPLATES.find((t) => t.name === 'Chasing Cornwallis Challenge')!;
const cc = newEvent({ ...tcc, start: '2027-01-01', end: '2027-12-31' });
const oct = (evs: (typeof cc)[]) => entriesBetween(new Date('2027-10-01T00:00:00Z'), new Date('2027-11-01T00:00:00Z'), evs).filter((e) => /K4|Cornwallis/.test(e.name));
ok(oct([]).length === 2 && oct([cc]).length === 2 && oct([cc]).every((e) => e.event === cc), 'Chasing Cornwallis: K4M and K4Y stay separate, linked to your Event');
ok(inMyEvents(oct([])[0], [cc]) && !inMyEvents(oct([])[0], []), 'knows the challenge is in your Events');
ok(first('cc-k4a').includes('2027-06-25T00:00') && runsOf(CAL_DEFS.find((x) => x.id === 'cc-k4a')!, Y0, Y1)[0].end.toISOString() === '2027-07-11T00:00:00.000Z', 'K4A: Jun 25 – Jul 10');
// Cabrillo
const q = (call: string, t: string, mode: string, extra: Partial<Qso> = {}) => ({ id: call, call, timeOn: t, freqHz: 7025000, mode, rstSent: '599', rstRcvd: '579', myCall: 'K7STY', ...extra }) as Qso;
const cab = cabrillo([q('W1AW', '2026-11-28T01:02:00Z', 'CW', { comment: '5' })], { call: 'K7STY', contest: 'CQ-WW-CW', sentExch: '{RST} 3', power: 'LOW', operator: 'K7STY', version: '1', mode: 'CW' });
ok(/QSO: 7025  CW 2026-11-28 0102 K7STY {9}599 3 {10}W1AW {10}579 5/.test(cab), 'Cabrillo QSO line');
ok(cab.startsWith('START-OF-LOG: 3.0') && cab.includes('END-OF-LOG:'), 'Cabrillo header/footer');
console.log(failed ? `${failed} FAILED` : 'All calendar tests passed');
process.exit(failed ? 1 : 0);
