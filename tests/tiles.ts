import assert from 'node:assert/strict';
import { looksQrp, multipart, sendTilesActivation, stackedWith, tilesAdif, tilesCounts, tilesFields, tilesMode, tilesSelfSpot, TILES_API } from '../src/net/tiles';
import { routeFor, sendSelfSpots } from '../src/spots/selfspot';
import type { Qso } from '../src/log/qso';
import type { ActGroup } from '../src/actfiles';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const q = (i: number, mode: string, extra: Partial<Qso> = {}): Qso => ({
  id: `q${i}`, timeOn: `2026-12-20T18:${String(i).padStart(2, '0')}:00Z`, call: `N${i}CALL`, freqHz: 14_074_000, mode, rstSent: '59', rstRcvd: '59',
  myCall: 'N0CALL', myActs: [{ sig: 'Tiles', ref: 'DM43GL' }, { sig: 'POTA', ref: 'US-1061' }], powerW: 5, ...extra,
});
const g: ActGroup = { sig: 'Tiles', ref: 'DM43GL', date: '2026-12-20', qsos: [q(1, 'SSB'), q(2, 'CW'), q(3, 'FT8'), q(4, 'MFSK', { submode: 'FT4' })] };
let calls: { url: string; init: { method?: string; headers: Record<string, string>; body: string } }[] = [];
const reply = (status: number, body: unknown) => {
  calls = [];
  (globalThis as { fetch: unknown }).fetch = async (url: string, init: { method?: string; headers: Record<string, string>; body: string }) => {
    calls.push({ url, init });
    return { status, text: async () => JSON.stringify(body) };
  };
};

await t('modes map to the ones Tiles accepts', () => {
  assert.equal(tilesMode('USB'), 'SSB'); assert.equal(tilesMode('CW'), 'CW'); assert.equal(tilesMode('JS8'), 'JS8Call');
  assert.equal(tilesMode('ft4'), 'FT4'); assert.equal(tilesMode('RTTY'), 'Other'); assert.equal(tilesMode('PSK31'), 'PSK31');
});
await t('contacts split into regular and FT8-family', () => assert.deepEqual(tilesCounts(g.qsos), { qso: 2, ft8: 2 }));
await t('QRP only when every contact is 10 W or less, on HF', () => {
  assert.equal(looksQrp(g.qsos), true);
  assert.equal(looksQrp([...g.qsos, q(5, 'SSB', { powerW: 100 })]), false);
  assert.equal(looksQrp([q(6, 'SSB', { powerW: undefined })]), false);
  assert.equal(looksQrp([q(7, 'FM', { freqHz: 146_520_000 })]), false);
});
await t('stacked programmes become activation types and refs', () => {
  const s = stackedWith(g);
  assert.deepEqual(s.types, ['Tile', 'Park']); assert.deepEqual(s.pota, ['US-1061']); assert.deepEqual(s.sota, []);
});
await t('activation fields', () => {
  const f = tilesFields(g, 'n0call', { distance: 2.5, elevation: 812.4, carry: 15, qrp: true, pets: true });
  assert.equal(f.call_sign, 'N0CALL'); assert.equal(f.activation_type, 'Tile,Park'); assert.equal(f.maidenhead_grid, 'DM43GL');
  assert.equal(f.activation_date, '2026-12-20'); assert.equal(f.qso_count, '2'); assert.equal(f.ft8_qso_count, '2');
  assert.equal(f.distance, '2.5'); assert.equal(f.elevation_gain, '812'); assert.equal(f.ruck_weight, '15');
  assert.equal(f.qrp_activation, 'true'); assert.equal(f.with_pets, 'true'); assert.equal(f.with_kids, 'false'); assert.equal(f.is_public, 'true');
  assert.equal(f.pota_ref, 'US-1061');
  assert.ok(Math.abs(Number(f.latitude) - 33.4792) < 0.01 && Math.abs(Number(f.longitude) + 111.4583) < 0.01, `${f.latitude},${f.longitude}`);
  assert.ok(!('notes' in tilesFields(g, 'N0CALL', { notes: '  ' })));
});
await t('ADIF carries the tile as MY_GRIDSQUARE and the station call', () => {
  const a = tilesAdif(g, 'N0CALL', '1.0.0');
  assert.equal((a.match(/<EOR>/gi) ?? []).length, 4);
  assert.ok(/<MY_GRIDSQUARE:6>DM43GL/i.test(a) && /<STATION_CALLSIGN:6>N0CALL/i.test(a));
  const keep = tilesAdif({ ...g, qsos: [q(1, 'SSB', { myGrid: 'DM43gl12' })] }, 'N0CALL', '1');
  assert.ok(/<MY_GRIDSQUARE:8>DM43gl12/i.test(keep), 'a more exact grid inside the tile is kept');
});
await t('multipart body', () => {
  const m = multipart({ a: '1' }, { field: 'adif', name: 'x.adi', text: '<EOR>' }, 'BB');
  assert.equal(m.type, 'multipart/form-data; boundary=BB');
  assert.equal(m.body, '--BB\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n--BB\r\nContent-Disposition: form-data; name="adif"; filename="x.adi"\r\nContent-Type: application/octet-stream\r\n\r\n<EOR>\r\n--BB--\r\n');
});
await t('activation upload: key header, fields and the ADIF file', async () => {
  reply(200, { success: true, activation: { id: 'abc', points: 42.5 } });
  const r = await sendTilesActivation('KEY123', g, 'N0CALL', '1.0.0', { distance: 1 });
  assert.equal(r.ok, true); assert.equal(r.points, 42.5); assert.match(r.message, /42\.5 points/);
  assert.equal(calls[0].url, `${TILES_API}/activations`); assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['x-api-key'], 'KEY123');
  assert.match(calls[0].init.headers['Content-Type'], /^multipart\/form-data; boundary=/);
  assert.ok(calls[0].init.body.includes('name="call_sign"\r\n\r\nN0CALL') && calls[0].init.body.includes('filename="N0CALL@DM43GL-20261220.adi"'));
});
await t('activation upload: refused key is reported', async () => {
  reply(401, { error: 'Invalid API key' });
  const r = await sendTilesActivation('BAD', g, 'N0CALL', '1', {});
  assert.equal(r.ok, false); assert.match(r.message, /Invalid API key/);
});
await t('self-spot goes straight to Tiles with the PIN', async () => {
  reply(200, { ok: true });
  const r = await tilesSelfSpot('n0call', '1234', 'DM43GL', 14_285_000, 'USB', 'CQ TILE');
  assert.equal(r.ok, true);
  const b = JSON.parse(calls[0].init.body);
  assert.equal(calls[0].url, `${TILES_API}/self-spot`);
  assert.deepEqual(b, { call_sign: 'N0CALL', pin: '1234', grid: 'DM43GL', freq: '14285.0', mode: 'SSB', comment: 'CQ TILE' });
  reply(200, { ok: true });
  await tilesSelfSpot('N0CALL', '1234', 'DM43GL', 14_285_000, 'USB', 'QRT thanks all');
  assert.deepEqual(JSON.parse(calls[0].init.body), { call_sign: 'N0CALL', pin: '1234', qrt: true });
});
await t('self-spot routing: Tiles needs only the PIN, no Spothole key', async () => {
  const k = { hotaKey: '', spotholeKey: '', gmaPassword: '', tilesPin: '' };
  assert.equal(routeFor('Tiles', k).ready, false);
  assert.deepEqual(routeFor('Tiles', { ...k, tilesPin: '9' }), { via: 'tilesontheair.com', ready: true });
  reply(401, { error: 'Invalid callsign or PIN' });
  const res = await sendSelfSpots({ myCall: 'N0CALL', freqHz: 7_030_000, mode: 'CW', comment: '', activations: [{ sig: 'Tiles', ref: 'DM43GL' }] }, { ...k, tilesPin: '9' });
  assert.equal(res.length, 1); assert.equal(res[0].target, 'Tiles DM43GL'); assert.equal(res[0].ok, false); assert.match(res[0].message, /PIN/);
  assert.equal(calls.length, 1, 'nothing sent to Spothole');
});

console.log(fails ? `${fails} FAILED` : 'All Tiles tests passed');
process.exit(fails ? 1 : 0);
