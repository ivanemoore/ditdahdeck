// The usage-statistics Worker's logic, run against a local SQLite database standing in for Cloudflare D1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
// @ts-expect-error plain JS module
import worker, { clean, grouped, record, rollup, summary } from '../server/stats/src/index.js';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../server/stats/schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
    run: async () => db.prepare(sql).run(...(args as never[])),
  });
  return { prepare: (sql: string) => stmt(sql), raw: db };
}
const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const rep = (n: number, extra: Record<string, unknown> = {}) => ({ v: 1, id: id(n), platform: 'mac', form: 'desktop', app: '1.0.0-beta.2', rig: 'ft710', features: ['activate'], modes: ['ssb'], setup: [], qsos: '1-9', ...extra });
const DAY = 86_400_000, NOW = Date.parse('2026-12-24T12:00:00Z');

await t('reports are checked and tidied', () => {
  assert.equal(clean({ v: 2, id: id(1) }), null);
  assert.equal(clean({ v: 1, id: 'K7STY' }), null, 'only a random id is accepted');
  const r = clean({ ...rep(1), platform: 'amiga', rig: '<script>', features: ['ft8', 'FT8 ', 'ft8', '<b>', 5], qsos: 'lots' });
  assert.equal(r.platform, 'web'); assert.equal(r.rig, 'none'); assert.deepEqual(r.data.features, ['ft8']); assert.equal(r.data.qsos, '0');
  assert.ok(!('callsign' in r) && !('grid' in r));
});
await t('one row per install per day, and the id is never stored', async () => {
  const db = d1();
  await record(db, clean(rep(1)), 'US', 'salt', NOW);
  await record(db, clean(rep(1, { features: ['digital'], modes: ['ft8'], qsos: '10-49' })), 'US', 'salt', NOW + 1000);
  const rows = db.raw.prepare('SELECT * FROM pings').all() as { uid: string; data: string }[];
  assert.equal(rows.length, 1);
  assert.ok(!rows[0].uid.includes('00000001') && rows[0].uid.length === 64);
  const data = JSON.parse(rows[0].data);
  assert.deepEqual(data.features, ['activate', 'digital']); assert.deepEqual(data.modes, ['ft8', 'ssb']); assert.equal(data.qsos, '10-49');
});
await t('summary: active installs, breakdowns and small countries hidden', async () => {
  const db = d1();
  for (let i = 0; i < 6; i++) await record(db, clean(rep(i)), 'US', 's', NOW);
  await record(db, clean(rep(10, { platform: 'android', form: 'phone', rig: 'qmx', features: ['ft8'] })), 'NZ', 's', NOW);
  await record(db, clean(rep(11, { platform: 'android', form: 'phone' })), 'CA', 's', NOW - 10 * DAY);
  await record(db, clean(rep(12)), 'DE', 's', NOW - 40 * DAY);
  const s = await summary(db, NOW);
  assert.deepEqual(s.active, { day: 7, week: 7, month: 8 });
  assert.equal(s.allTime, 9);
  assert.deepEqual(s.platforms, { mac: 6, android: 2 });
  assert.deepEqual(s.countries, { US: 6, other: 2 }, 'NZ and CA (1 each) are lumped together');
  assert.equal(s.rigs.ft710, 7); assert.equal(s.rigs.qmx, 1);
  assert.equal(s.features.activate, 7); assert.equal(s.features.ft8, 1);
  assert.equal(s.forms.phone, 2);
  assert.ok(s.daily.some((d: { day: string; mac?: number }) => d.day === '2026-12-24' && d.mac === 6));
});
await t('daily job keeps the counts and deletes old pings', async () => {
  const db = d1();
  await record(db, clean(rep(1)), 'US', 's', NOW - 100 * DAY);
  await record(db, clean(rep(2)), 'US', 's', NOW - 1 * DAY);
  await rollup(db, NOW);
  assert.equal((db.raw.prepare('SELECT COUNT(*) AS n FROM pings').get() as { n: number }).n, 1);
  assert.deepEqual(db.raw.prepare('SELECT day, platform, n FROM daily').all().map((x) => ({ ...x })), [{ day: '2026-12-23', platform: 'mac', n: 1 }]);
  const s = await summary(db, NOW);
  assert.equal(s.allTime, 2, 'all-time count survives');
  assert.deepEqual(s.daily.map((d: { day: string }) => d.day), ['2026-12-23']);
});
await t('QSOs by mode: checked, added up across reports and installs, shown as totals', async () => {
  const c = clean(rep(1, { qsoModes: { ft8: 12, ssb: 3, '<b>': 5, cw: -2, fm: 1.5, js8: 99999 } }));
  assert.deepEqual(c.data.qsoModes, { ft8: 12, ssb: 3, js8: 10000 }, 'bad names and numbers dropped, capped at 10,000');
  assert.deepEqual(clean(rep(1)).data.qsoModes, {}, 'older apps send none');
  const db = d1();
  await record(db, clean(rep(1, { qsoModes: { ft8: 12, ssb: 3 } })), 'US', 's', NOW);
  await record(db, clean(rep(1, { qsoModes: { ft8: 5, cw: 2 } })), 'US', 's', NOW + 1000); // a second report the same day
  await record(db, clean(rep(2, { qsoModes: { ft8: 1 } })), 'US', 's', NOW - 3 * DAY);
  await record(db, clean(rep(3, { qsoModes: { ft8: 100 } })), 'US', 's', NOW - 40 * DAY); // older than 30 days
  const s = await summary(db, NOW);
  assert.deepEqual(s.qsoModes, { ft8: 18, ssb: 3, cw: 2 });
});
await t('grouping helper', () => assert.deepEqual(grouped({ US: 9, GB: 2, XX: 4 }), { US: 9, other: 6 }));
await t('HTTP: ping and summary with CORS', async () => {
  const db = d1();
  const env = { DB: db, SALT: 'x' };
  const bad = await worker.fetch(new Request('https://s/v1/ping', { method: 'POST', body: '{"v":1,"id":"N0CALL"}' }), env, {});
  assert.equal(bad.status, 400);
  const okRes = await worker.fetch(Object.assign(new Request('https://s/v1/ping', { method: 'POST', body: JSON.stringify(rep(3)) }), { cf: { country: 'US' } }), env, {});
  assert.equal(okRes.status, 200); assert.equal(okRes.headers.get('Access-Control-Allow-Origin'), '*');
  const big = await worker.fetch(new Request('https://s/v1/ping', { method: 'POST', body: 'x'.repeat(5000) }), env, {});
  assert.equal(big.status, 413);
});

console.log(fails ? `${fails} FAILED` : 'All stats server tests passed');
process.exit(fails ? 1 : 0);
