import assert from 'node:assert/strict';
const store = new Map<string, string>();
(globalThis as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const { formOf, newId, noteFeature, platformName, report, sendIfDue, setupOf } = await import('../src/usage');
const { defaults } = await import('../src/settings');
import type { Qso } from '../src/log/qso';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const s = { ...defaults(), myCall: 'K7STY', myGrid: 'DM43CF', rig: 'g90' as const, stats: { asked: true, on: true, id: newId() } };
s.uploads = { ...s.uploads, qrzKey: 'SECRETKEY123', tilesKey: 'TK' };
s.spotting = { ...s.spotting, spotholeKey: 'SH-KEY' };
const q = (mode: string, submode?: string): Qso => ({ id: mode, timeOn: new Date().toISOString(), call: 'N0CALL', freqHz: 14_074_000, mode, submode, rstSent: '', rstRcvd: '', myCall: 'K7STY', myGrid: 'DM43CF' });

await t('platform and form', () => {
  assert.equal(platformName('electron', 'Mozilla (Macintosh; Intel Mac OS X)'), 'mac');
  assert.equal(platformName('electron', 'Windows NT'), 'windows');
  assert.equal(platformName('android'), 'android'); assert.equal(platformName('web'), 'web');
  assert.equal(formOf('android', 400), 'phone'); assert.equal(formOf('android', 800), 'tablet'); assert.equal(formOf('electron', 400), 'desktop');
});
await t('setup lists services by name only', () => {
  const st = setupOf(s);
  assert.ok(st.includes('qrz') && st.includes('tiles') && st.includes('spothole'));
  assert.ok(!JSON.stringify(st).includes('SECRET') && !JSON.stringify(st).includes('SH-KEY'));
});
await t('the report has nothing personal in it', () => {
  noteFeature('activate'); noteFeature('activate'); noteFeature('Bad Name!'); noteFeature('ft8-screen');
  const r = report(s, [q('USB'), q('MFSK', 'FT4'), q('CW'), q('PSK31')], 'android', '1.0.0-beta.2');
  assert.deepEqual(r.features, ['activate', 'ft8-screen']);
  assert.deepEqual(r.modes, ['cw', 'ft4', 'psk', 'ssb']);
  assert.equal(r.qsos, '1-9'); assert.equal(r.rig, 'g90'); assert.equal(r.platform, 'android');
  const text = JSON.stringify(r);
  for (const bad of ['K7STY', 'DM43', 'N0CALL', '14074', 'SECRET', 'TK"']) assert.ok(!text.includes(bad), `no ${bad}`);
  assert.deepEqual(Object.keys(r).sort(), ['app', 'features', 'form', 'id', 'modes', 'platform', 'qsos', 'rig', 'setup', 'v']);
});
await t('sent once a day, only when on, and the used list starts over', async () => {
  const sent: unknown[] = [];
  const post = async (url: string, body: unknown) => { sent.push([url, body]); return { status: 200 }; };
  const now = Date.parse('2026-12-24T15:00:00Z');
  assert.equal(await sendIfDue(s, [], 'electron', '1', post, () => {}, now, 'https://stats.example/'), true);
  assert.equal((sent[0] as string[])[0], 'https://stats.example/v1/ping');
  assert.equal(await sendIfDue(s, [], 'electron', '1', post, () => {}, now + 3600_000, 'https://stats.example'), false, 'not twice a day');
  assert.equal(await sendIfDue(s, [], 'electron', '1', post, () => {}, now + 86_400_000, 'https://stats.example'), true, 'next day');
  assert.deepEqual(report(s, [], 'web', '1').features, [], 'features cleared after sending');
  const off = { ...s, stats: { asked: true, on: false, id: s.stats.id } };
  assert.equal(await sendIfDue(off, [], 'electron', '1', post, () => {}, now + 2 * 86_400_000, 'https://stats.example'), false);
  assert.equal(await sendIfDue(s, [], 'electron', '1', post, () => {}, now + 3 * 86_400_000, ''), false, 'no address: nothing sent');
  const failing = async () => ({ status: 500 });
  const s2 = { ...s, stats: { ...s.stats, lastDay: undefined } };
  assert.equal(await sendIfDue(s2, [], 'electron', '1', failing, () => {}, now, 'https://x'), false);
  assert.equal(s2.stats.lastDay, undefined, 'a failed send is tried again');
});

console.log(fails ? `${fails} FAILED` : 'All usage report tests passed');
process.exit(fails ? 1 : 0);
