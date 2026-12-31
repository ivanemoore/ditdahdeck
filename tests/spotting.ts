// Spot feed (API v3), n-fer ADIF and self-spot request tests. Network calls are intercepted.
import { normalizeSpothole, SpotholeFeed, filterSpots, modeKey } from '../src/spots/spots';
import { latLonToGrid, sameGrid } from '../src/geo';
import { nearbyRefs } from '../src/spots/refs';
import { routeFor, sendSelfSpots } from '../src/spots/selfspot';
import { toAdifRecord, type Qso } from '../src/log/qso';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const g = globalThis as any;
const calls: { url: string; init?: any }[] = [];
let respond: (url: string) => { status: number; body: unknown } = () => ({ status: 200, body: [] });
g.fetch = async (url: string, init?: any) => {
  calls.push({ url, init });
  const r = respond(url);
  return { ok: r.status < 300, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) };
};

// v3 spot shape (captured from spothole.app/api/v3)
const v3 = { id: 'x1', dx_call: 'JR3UFI/3', dx_qth: 'JP-1988 Negoroyama Park', dx_country: 'Japan', dx_continent: 'AS', dx_latitude: 34.29, dx_longitude: 135.33,
  de_call: 'JN1ILK', mode: 'CW', freq: 7002000, comment: 'RBN 12 dB', qrt: false, from_skimmer: true, activities: ['POTA', 'WWFF'],
  activity_refs: [{ activity: 'POTA', id: 'JP-1988', name: 'Negoroyama Park' }, { activity: 'WWFF', id: 'JAFF-0001', name: 'X' }],
  time: Date.now() / 1000 - 30, received_time: Date.now() / 1000 - 29 };
const s = normalizeSpothole(v3)!;
ok(s.sig === 'POTA' && s.sigs.join() === 'POTA,WWFF' && s.refs[0].id === 'JP-1988' && s.refs[1].sig === 'WWFF', 'v3 activities + activity_refs parsed');
const wwffOnly = filterSpots([s], { sigs: new Set(['WWFF']), includeDx: false, band: null, modes: new Set(), maxAgeMin: 30, hideQrt: true }, () => '40');
ok(wwffOnly.length === 1, 'dual POTA+WWFF spot matches a WWFF-only filter');
const tiles = normalizeSpothole({ ...v3, id: 't', activities: ['Tiles'], activity_refs: [{ activity: 'Tiles', id: 'DM33' }] })!;
ok(tiles.sig === 'Tiles', 'Tiles on the Air keeps Spothole name');

// Feed: first poll asks for activity spots in the last hour, then only newer ones.
respond = () => ({ status: 200, body: [v3] });
const feed = new SpotholeFeed();
await feed.poll(false);
ok(/api\/v3\/spots\?needs_activity=true&max_age=3600/.test(calls[0].url), `first poll: needs_activity + max_age (${calls[0].url.split('?')[1]})`);
respond = () => ({ status: 200, body: [] });
const after = await feed.poll(false);
ok(new RegExp(`received_since=${v3.received_time}`).test(calls[1].url) && after.length === 1, 'second poll: received_since, keeps earlier spots');
await feed.poll(true);
ok(!/needs_activity/.test(calls[2].url) && /max_age=1200/.test(calls[2].url), 'DX toggle: unfiltered feed, store reset');

// ADIF with POTA two-fer + HOTA
const q: Qso = { id: 'q', timeOn: '2026-12-19T05:00:00Z', call: 'W1AW', freqHz: 14_062_000, mode: 'CW', rstSent: '599', rstRcvd: '599',
  myCall: 'N0CALL', myRef: 'US-1061, US-1062, US-H0007', myActs: [{ sig: 'POTA', ref: 'US-1061' }, { sig: 'POTA', ref: 'US-1062' }, { sig: 'HOTA', ref: 'US-H0007' }] };
const a = toAdifRecord(q);
ok(a.includes('<MY_POTA_REF:15>US-1061,US-1062') && a.includes('<MY_SIG:4>POTA') && a.includes('<MY_SIG_INFO:7>US-1061'), 'ADIF two-fer MY_POTA_REF + MY_SIG');

// Routing
const noKeys = { hotaKey: '', spotholeKey: '', gmaPassword: '', tilesPin: '' };
ok(routeFor('POTA', noKeys).ready && !routeFor('HOTA', noKeys).ready && !routeFor('SOTA', noKeys).ready, 'routes: POTA ready, HOTA/SOTA need keys');

// Self-spot requests
calls.length = 0;
respond = (url) => ({ status: url.includes('spothole') ? 201 : 200, body: url.includes('cqhota') ? { created: 1 } : 'OK' });
const res = await sendSelfSpots({ myCall: 'N0CALL', freqHz: 14_062_000, mode: 'CW', comment: 'QRP', activations: [
  { sig: 'POTA', ref: 'US-1061' }, { sig: 'POTA', ref: 'US-1062' }, { sig: 'HOTA', ref: 'US-H0007' }, { sig: 'LLOTA', ref: 'US-0123' }, { sig: 'SOTA', ref: 'W7A/MN-001' },
] }, { hotaKey: 'hik_abc', spotholeKey: 'shk', gmaPassword: '', tilesPin: '' });
const pota = calls.filter((c) => c.url === 'https://api.pota.app/spot').map((c) => JSON.parse(c.init.body));
ok(pota.length === 2 && pota[0].reference === 'US-1061' && pota[1].reference === 'US-1062' && pota[0].frequency === '14062.0' && pota[0].activator === 'N0CALL', 'POTA: one spot per park, kHz string');
const h = calls.find((c) => c.url.includes('cqhota'))!;
ok(h.init.headers['X-Integration-Key'] === 'hik_abc' && JSON.parse(h.init.body).references.join() === 'US-H0007' && JSON.parse(h.init.body).freq_khz === 14062, 'HOTA: integration key header + refs');
const sh = calls.find((c) => c.url.includes('spothole'))!;
const shb = JSON.parse(sh.init.body);
ok(sh.init.headers['X-API-Key'] === 'shk' && shb.spot.activities.join() === 'LLOTA,SOTA' && shb.spot.activity_refs.length === 2 && shb.handling.upstream_providers.join() === 'SOTA' && shb.spot.freq === 14062000, 'Spothole: activities, refs, upstream SOTA');
ok(res.length === 4 && res.every((r) => r.ok), 'all results OK');
calls.length = 0;
const r2 = await sendSelfSpots({ myCall: 'N0CALL', freqHz: 7_030_000, mode: 'CW', comment: '', activations: [{ sig: 'HOTA', ref: 'US-H0007' }] }, noKeys);
ok(calls.length === 0 && !r2[0].ok, 'missing HOTA key: nothing sent, clear error');

ok(['CW', 'SSB', 'SSB', 'FT8', 'PSK', 'RTTY', 'JS8'].join() === ['CW', 'USB', 'LSB', 'FT8', 'PSK31', 'RTTY', 'JS8'].map(modeKey).join(), 'mode filter keys');
ok(latLonToGrid(33.4639, -111.482) === 'DM43gl' && latLonToGrid(51.5, -0.12) === 'IO91wm' && !sameGrid('DM43CF', 'DM43gl') && sameGrid('DM43', 'DM43gl'), 'grid from lat/lon + comparison');
// Nearby: real /refs answer around Lost Dutchman (captured from spothole.app)
const REFS = [
  ['SOTA', 'W7A/PN-022', 'Superstition Peak, North', 33.4393, -111.4487], ['PARC', 'US-AZ-1061', 'Lost Dutchman State Park', 33.4639, -111.482],
  ['SOTA', 'W7A/MN-074', 'Bulldog peak', 33.4974, -111.5321], ['WWFF', 'KFF-1061', 'Lost Dutchman', 33.46391, -111.48152],
  ['WHOTA', 'WHOTA-AZ-1588', 'Waffle House', 33.38845, -111.54509], ['POTA', 'US-1061', 'Lost Dutchman State Park', 33.4639, -111.482],
].map(([activity, id, name, latitude, longitude]) => ({ activity, id, name, latitude, longitude }));
calls.length = 0;
respond = () => ({ status: 200, body: REFS });
const near = await nearbyRefs(33.4641, -111.4815, ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HOTA', 'GMA', 'HEMA', 'Tiles']);
const likely = near.filter((r) => r.likely).map((r) => `${r.sig} ${r.ref}`);
ok(likely.sort().join() === 'POTA US-1061,Tiles DM43gl,WWFF KFF-1061', `likely here: ${likely.join(', ')}`);
ok(near.every((r, i) => !i || near[i - 1].distM <= r.distM), `closest first (${near.map((r) => Math.round(r.distM)).join(', ')} m)`);
ok(near.some((r) => r.ref === 'W7A/PN-022' && !r.likely) && !near.some((r) => r.sig === 'PARC' || r.sig === 'WHOTA'), 'far summits listed unticked; non-program refs dropped');
ok(/\/refs\?bbox=-111\.5815,33\.3641,-111\.3815,33\.5641&activity=POTA%2CSOTA/.test(calls[0].url), 'bbox query ±0.1°, programs only');
console.log(failed ? `\n${failed} FAILED` : '\nAll spotting tests passed');
g.process.exit(failed ? 1 : 0);
