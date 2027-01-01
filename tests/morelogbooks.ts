// HamQTH, Wavelog and Ham365 uploads (network mocked; fake calls only).
import assert from 'node:assert/strict';
import { ham365Insert, hamqthInsert, hamqthQso, wavelogBase, wavelogInsert, wavelogStations, defaultUploads } from '../src/net/uploads';
import type { Qso } from '../src/log/qso';

const q: Qso = { id: 't1', timeOn: '2026-12-30T20:15:00Z', call: 'N0XYZ', freqHz: 14_285_000, mode: 'SSB', submode: 'USB', rstSent: '59', rstRcvd: '57', myCall: 'N0CALL', grid: 'EM12' };
let last: { url: string; init: { method?: string; headers?: Record<string, string>; body?: string } } | null = null;
const mock = (status: number, body: string) => { (globalThis as { fetch: unknown }).fetch = async (url: string, init: never) => { last = { url, init }; return { status, ok: status < 300, text: async () => body }; }; };

// HamQTH: lower-case ADIF fields, SSB without the sideband, a bearer token.
const h = hamqthQso(q);
assert.equal(h.call, 'N0XYZ'); assert.equal(h.band, '20m'); assert.equal(h.mode, 'SSB'); assert.equal(h.submode, undefined); assert.equal(h.qso_date, '20261230');
mock(201, '{"qso":{}}');
assert.equal((await hamqthInsert('tok', q)).ok, true);
assert.equal(last!.url, 'https://www.hamqth.com/api/v2/log/qso'); assert.equal(last!.init.headers!.Authorization, 'Bearer tok');
assert.equal(JSON.parse(last!.init.body!).qso.call, 'N0XYZ');
mock(409, '{"error":"duplicate"}'); assert.equal((await hamqthInsert('tok', q)).dupe, true);
mock(401, ''); const r401 = await hamqthInsert('tok', q); assert.ok(!r401.ok && r401.auth);

// Wavelog: the address as typed → the API base; api/qso with the key, station and ADIF.
assert.equal(wavelogBase('log.example.com/'), 'https://log.example.com/index.php/api');
assert.equal(wavelogBase('https://log.example.com/index.php'), 'https://log.example.com/index.php/api');
const s = { ...defaultUploads(), wavelogUrl: 'https://log.example.com', wavelogKey: 'k', wavelogStation: '3' };
mock(201, '{"status":"created","type":"adif","string":"..."}');
assert.equal((await wavelogInsert(s, q)).ok, true);
assert.equal(last!.url, 'https://log.example.com/index.php/api/qso');
const body = JSON.parse(last!.init.body!); assert.equal(body.station_profile_id, '3'); assert.match(body.string, /<CALL:5>N0XYZ/);
mock(400, '{"status":"failed","reason":"missing api key"}'); assert.match((await wavelogInsert(s, q)).message, /API key/);
mock(200, '[{"station_id":"3","station_profile_name":"Home","station_callsign":"N0CALL","station_active":"1"}]');
assert.deepEqual(await wavelogStations('log.example.com', 'k'), [{ id: '3', name: 'Home', call: 'N0CALL', active: true }]);
assert.equal((await wavelogInsert({ ...s, wavelogUrl: 'http://log.example.com' }, q)).ok, false, 'https only');

// Ham365 / HRDLOG.net: newentry.aspx with the upload code.
mock(200, '<?xml version="1.0"?><insert>1</insert>');
assert.equal((await ham365Insert({ ...defaultUploads(), ham365Code: 'abc' }, q)).ok, true);
assert.match(last!.init.body!, /Callsign=N0CALL/); assert.match(last!.init.body!, /Code=abc/); assert.match(last!.init.body!, /App=DitDahDeck/);
mock(200, '<error>Invalid upload code</error>'); assert.match((await ham365Insert({ ...defaultUploads(), ham365Code: 'x' }, q)).message, /upload code/);
// Nothing inserted and no error ("Ham365: 0 0" in a Jan 2027 diagnostics report): HRDLOG already has the QSO.
mock(200, '<?xml version="1.0"?><NewEntry><insert>0</insert><update>0</update></NewEntry>');
{ const r = await ham365Insert({ ...defaultUploads(), ham365Code: 'abc' }, q); assert.ok(r.ok && r.dupe, 'insert 0 with no error is a duplicate, not a failure'); }
console.log('PASS  HamQTH, Wavelog and Ham365 uploads (mocked)');
