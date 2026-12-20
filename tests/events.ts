// Event progress: bonus stations, W7O twice, dates, upgrading old empty events.
import { EVENT_TEMPLATES, eventsFor, newEvent, progress, progressLabel, stillNeeds, upgradeEvents } from '../src/events';
import type { Qso } from '../src/log/qso';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const q = (call: string, t: string, mhz = 14.25, mode = 'SSB'): Qso => ({ id: call + t + mhz, call, timeOn: t, freqHz: mhz * 1e6, mode, rstSent: '59', rstRcvd: '59', myCall: 'K7STY' });

const xmas = { ...newEvent(EVENT_TEMPLATES[0]), start: '2026-12-14', end: '2026-12-25' };
const log = [q('W2P', '2026-12-15T01:00:00Z'), q('W2D', '2026-12-16T01:00:00Z'), q('GB12XMAS', '2026-12-17T01:00:00Z'), q('W2T', '2026-12-10T01:00:00Z')];
let pr = progress(xmas, log);
ok(pr.count === 2 && pr.bonus.size === 1 && progressLabel(pr) === '2/12 +1', `12 Days: 2 of 12 + 1 bonus, early W2T not counted (${progressLabel(pr)})`);
ok(!stillNeeds(pr, 'W2P') && stillNeeds(pr, 'W2T') && !stillNeeds(pr, 'GB12XMAS') && stillNeeds(pr, 'VA2XMS'), 'still-needed checks');
ok(eventsFor('VA2XMS', [xmas], new Date('2026-12-19T00:00:00Z')).length === 1 && eventsFor('W2P', [xmas], new Date('2026-12-26T12:00:00Z')).length === 0, 'bonus stations match; event ends Dec 25');

const big = { ...newEvent(EVENT_TEMPLATES[1]), start: '2026-10-13', end: '2026-10-21' };
const blog = ['W7B', 'W7I', 'W7G', 'W7F', 'W7T'].map((c, i) => q(c, `2026-10-1${4 + (i % 5)}T00:00:00Z`)).concat([q('W7O', '2026-10-15T00:00:00Z'), q('W7O', '2026-10-15T00:10:00Z')]);
pr = progress(big, blog);
ok(pr.count === 6 && !pr.done && stillNeeds(pr, 'W7O'), `BIGFOOT: second W7O on the same band/mode/day doesn't count (${progressLabel(pr)})`);
pr = progress(big, [...blog, q('W7O', '2026-10-16T00:00:00Z', 7.2, 'SSB')]);
ok(pr.count === 7 && pr.done && !stillNeeds(pr, 'W7O'), `BIGFOOT spelled with W7O twice (${progressLabel(pr)})`);

const old = [{ id: 'x', name: '12 Days of Christmas', emoji: '🎄', start: '2026-12-25', end: '2027-01-05', calls: [], goal: 12, enabled: true, alert: true, note: '' }];
ok(upgradeEvents(old) && old[0].calls.length === 12 && old[0].start === '2026-12-14' && old[0].end === '2026-12-25' && old[0].bonus?.length === 2, 'old empty 12 Days event gets the stations and Dec 14–25');
console.log(failed ? `\n${failed} FAILED` : '\nAll event tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
