import assert from 'node:assert/strict';
import { PARC_API, PARC_REF, parcAdif, parcKey, parcSelfSpot, uploadParcLog , PARC_API_ENABLED } from '../src/net/parc';
import { routeFor, sendSelfSpots } from '../src/spots/selfspot';
import type { Qso } from '../src/log/qso';
import type { ActGroup } from '../src/actfiles';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
let calls: { url: string; init: { method?: string; headers: Record<string, string>; body?: string } }[] = [];
const reply = (status: number, body: unknown) => {
  calls = [];
  (globalThis as { fetch: unknown }).fetch = async (url: string, init: { method?: string; headers: Record<string, string>; body?: string }) => { calls.push({ url, init }); return { status, text: async () => JSON.stringify(body) }; };
};
const q = (i: number): Qso => ({ id: `q${i}`, timeOn: `2026-12-20T18:0${i}:00Z`, call: `N${i}CALL`, freqHz: 14_285_000, mode: 'SSB', rstSent: '59', rstRcvd: '59', myCall: 'N0CALL', myActs: [{ sig: 'PARC', ref: 'FR-ARA-0001' }, { sig: 'POTA', ref: 'FR-0001' }] });
const g: ActGroup = { sig: 'PARC', ref: 'FR-ARA-0001', date: '2026-12-20', qsos: [q(1), q(2)] };
const K = { hotaKey: '', spotholeKey: '', gmaPassword: '', tilesPin: '' };

await t('reference pattern and key choice', () => {
  assert.ok(PARC_REF.test('FR-ARA-0001') && PARC_REF.test('pl-ma-1234') && !PARC_REF.test('US-1234'));
  // While PARC's API is switched off (Dec 2026, waiting on PARC), a key typed in earlier isn't used.
  assert.equal(parcKey(' parc_mine '), PARC_API_ENABLED ? 'parc_mine' : '');
});
await t('self-spot: key header and body', async () => {
  reply(200, { ok: true });
  const r = await parcSelfSpot('parc_k', 'n0call', 'fr-ara-0001', 14_285_000, 'USB', 'QRV');
  assert.equal(r.ok, true);
  assert.equal(calls[0].url, `${PARC_API}/spots`); assert.equal(calls[0].init.headers['X-API-Key'], 'parc_k');
  assert.deepEqual(JSON.parse(calls[0].init.body!), { activator_callsign: 'N0CALL', park_reference: 'FR-ARA-0001', frequency: '14285', mode: 'SSB', comments: 'QRV' });
  reply(200, {});
  await parcSelfSpot('parc_k', 'N0CALL', 'FR-ARA-0001', 7_030_500, 'CW', 'QRT thanks');
  assert.equal(calls[0].url, `${PARC_API}/spots/qrt?activator_callsign=N0CALL`); assert.equal(calls[0].init.method, 'POST');
});
await t('self-spot: refused key is explained', async () => {
  reply(401, { detail: 'API key required. Use X-API-Key header.' });
  const r = await parcSelfSpot('bad', 'N0CALL', 'FR-ARA-0001', 14_285_000, 'SSB', '');
  assert.equal(r.ok, false); assert.match(r.message, /refused the API key: API key required/);
});
await t('a key without spot permission: PARC\'s words, no log-upload advice', async () => {
  reply(403, { detail: 'This API key is not allowed to post spots. Contact PARC.' });
  const r = await parcSelfSpot('k', 'N0CALL', 'US-AZ-0040', 14_285_000, 'SSB', '');
  assert.equal(r.message, 'PARC said no: This API key is not allowed to post spots. Contact PARC');
  reply(403, { detail: 'Consent required.' });
  const u = await uploadParcLog('k', g, 'N0CALL', '1');
  assert.match(u.message, /^PARC said no: Consent required\. Log uploads need your one-time consent/);
});
await t('routing: direct to PARC only with a key', async () => {
  assert.equal(routeFor('PARC', K).ready, false);
  if (!PARC_API_ENABLED) { assert.notEqual(routeFor('PARC', { ...K, parcKey: 'parc_x' }).via, 'parc-community.com', 'switched off: not sent to PARC directly'); return; }
  assert.deepEqual(routeFor('PARC', { ...K, parcKey: 'parc_x' }), { via: 'parc-community.com', ready: true });
  reply(200, {});
  const res = await sendSelfSpots({ myCall: 'N0CALL', freqHz: 14_285_000, mode: 'SSB', comment: 'QRT', activations: [{ sig: 'PARC', ref: 'FR-ARA-0001' }, { sig: 'PARC', ref: 'FR-ARA-0002' }] }, { ...K, parcKey: 'parc_x' });
  assert.equal(res.length, 1, 'QRT once for the whole activation'); assert.equal(calls.length, 1);
});
await t('log upload: ADIF with the park and the key', async () => {
  const a = parcAdif(g, 'N0CALL', '1');
  assert.equal((a.match(/<EOR>/gi) ?? []).length, 2);
  assert.ok(/<MY_SIG:4>PARC/i.test(a) && /<MY_SIG_INFO:11>FR-ARA-0001/i.test(a), a.slice(0, 400));
  reply(200, { message: 'Log accepted, 2 QSOs' });
  const r = await uploadParcLog('parc_k', g, 'N0CALL', '1');
  assert.equal(r.ok, true); assert.match(r.message, /Log accepted/);
  assert.equal(calls[0].url, `${PARC_API}/logs/upload`); assert.equal(calls[0].init.headers['X-API-Key'], 'parc_k');
  assert.ok(calls[0].init.body!.includes('name="park_reference"\r\n\r\nFR-ARA-0001') && calls[0].init.body!.includes('filename="N0CALL@FR-ARA-0001-20261220.adi"'));
});

console.log(fails ? `${fails} FAILED` : 'All PARC tests passed');
process.exit(fails ? 1 : 0);
