// Scheduling: frequencies, the Spothole alert body, posting (network mocked, fake call), Active trips in Schedules.
import { alertBody, freqsModes, parseFreqs, postAlert, scheduleLine, sitesFor, upstreamFor, type ScheduleItem } from '../src/schedule';
import { scheduleEntries, type SavedPlan } from '../src/plan';
import { tripSched, type TripStop } from '../src/trip';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const g = globalThis as any;
const calls: { url: string; init?: any }[] = [];
let respond: (url: string) => { status: number; body: unknown } = () => ({ status: 200, body: {} });
g.fetch = async (url: string, init?: any) => {
  calls.push({ url, init });
  const r = respond(url);
  return { ok: r.status < 300, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) };
};

ok(parseFreqs('14.285, 7185 10.110').join() === '14.285,7.185,10.11', 'frequencies in MHz or kHz');
ok(parseFreqs('').length === 0 && parseFreqs('abc').length === 0, 'no frequencies');
ok(freqsModes('14285 7.032', ['SSB', 'CW']) === '14.285 7.032 SSB CW', 'freqs_modes text');

const start = new Date(Date.now() + 2 * 86_400_000);
const it: ScheduleItem = { call: 'n0call', refs: [{ sig: 'POTA', ref: 'US-0001' }, { sig: 'WWFF', ref: 'KFF-0001' }], start, end: new Date(start.getTime() + 7200_000),
  freqs: '14.285', modes: ['SSB'], comment: 'test', grid: 'DM43aa', lat: 33.1234567, lon: -111.9 };
const b = alertBody(it);
ok(b.alert.dx_calls[0] === 'N0CALL' && b.alert.end_time - b.alert.start_time === 7200, 'call and times');
ok((b.alert.activities as string[]).join() === 'POTA,WWFF' && (b.alert.activity_refs as { id: string }[])[1].id === 'KFF-0001', 'n-fer references');
ok(b.alert.freqs_modes === '14.285 SSB' && b.alert.dx_grid === 'DM43aa' && b.alert.dx_latitude === 33.12346, 'frequencies, grid and place');
ok(/N0CALL|n0call/.test(scheduleLine(it)) && /POTA US-0001 \+ WWFF KFF-0001/.test(scheduleLine(it)) && /14\.285 MHz/.test(scheduleLine(it)), 'line to paste');
ok(upstreamFor({ POTA: ['Cluster', 'POTA'], SOTA: ['Cluster'] }, ['POTA', 'SOTA']).join() === 'POTA', 'forward only to the program\'s own site');
ok(sitesFor('SOTA', 'VK3/VC-001').length === 2 && sitesFor('Tiles', 'DM43gl').length === 0, 'program sites (ParksnPeaks for VK)');

// Posting: Spothole's /options says where it forwards, then POST /alert with the key.
respond = (u) => (u.includes('/options') ? { status: 200, body: { alert_submit_providers: { POTA: ['POTA'] } } } : { status: 201, body: 'OK' });
let r = await postAlert(it, 'k-123');
const post = calls.find((c) => c.url.endsWith('/api/v3/alert'));
ok(r.ok && !!post && JSON.parse(post!.init.body).handling.upstream_providers.join() === 'POTA', `posted and forwarded (${r.message})`);
ok(post?.init?.headers?.['X-API-Key'] === 'k-123', 'API key header');
respond = () => ({ status: 401, body: 'Error - API key not recognised.' });
r = await postAlert(it, 'bad');
ok(!r.ok && /API key/.test(r.message), 'bad key reported');
r = await postAlert({ ...it, end: new Date(Date.now() - 1000) }, 'k');
ok(!r.ok && /over/.test(r.message), 'past activation not posted');
r = await postAlert(it, '');
ok(!r.ok && /Spothole API key/.test(r.message), 'no key: says what\'s needed');

// Trip stops into schedule entries: two references at one spot at the same time are one n-fer.
const st = (sig: string, ref: string, ll: [number, number]): TripStop => ({ sig, ref, name: ref, ll, alongKm: 0, offKm: 0, stayMin: 60 } as unknown as TripStop);
const t0 = new Date(start), t1 = new Date(start.getTime() + 3600_000);
const sched = tripSched([
  { stop: st('POTA', 'US-1', [34, -111]), arrive: t0, leave: t1, part: '0' },
  { stop: st('WWFF', 'KFF-1', [34.001, -111]), arrive: t0, leave: t1, part: '0' },
  { stop: st('SOTA', 'W7A/X-1', [34.5, -111.5]), arrive: t1, leave: new Date(t1.getTime() + 5400_000), part: '0' },
]);
ok(sched.length === 2 && sched[0].refs.length === 2 && sched[1].minutes === 90, 'trip stops grouped into sites');

const trips = [{ id: 't1', name: 'Flagstaff', active: true, sched }, { id: 't2', name: 'Off', active: false, sched }];
let list = scheduleEntries([], trips);
ok(list.length === 2 && list[0].trip?.name === 'Flagstaff' && list[0].also?.[0].ref === 'KFF-1', 'Active trip\'s activations listed; inactive ones not');
const overlay: SavedPlan = { ...list[0], freqs: '7.185', comment: 'hello', start: '2000-01-01T00:00:00Z', postedAt: '2026-01-01T00:00:00Z' };
list = scheduleEntries([overlay], trips);
ok(list[0].freqs === '7.185' && list[0].comment === 'hello' && list[0].start === sched[0].start && !!list[0].postedAt, 'changes kept, times from the trip');
ok(scheduleEntries([overlay], [{ ...trips[0], active: false }]).length === 0, 'trip turned off: its activations leave Schedules');

console.log(failed ? `\n${failed} FAILED` : '\nAll schedule tests passed');
if (failed) process.exit(1);
