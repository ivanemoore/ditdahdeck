import assert from 'node:assert/strict';
import { applyMerged, emptyMeta, hash, localDoc, merge, metaFromMerged, publicSettings, secretPaths, stamp, unionStore, withLocalSecrets, type LocalState } from '../src/sync/state';
import { seal, unseal } from '../src/sync/crypto';
import type { Qso } from '../src/log/qso';

let fails = 0;
const t = async (n: string, f: () => void | Promise<void>) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const q = (id: string, call: string, time = '2026-12-20T12:00:00Z'): Qso => ({ id, call, timeOn: time, freqHz: 14074000, mode: 'FT8' } as Qso);
const S = (extra: object = {}) => ({ myCall: 'K7STY', rig: 'ft710', baudRate: 38400, uploads: { qrzKey: 'secret-1', lotwUser: 'K7STY' }, alerts: { calls: ['W1AW'] }, ...extra });
const device = (qsos: Qso[], settings: object, stores: Record<string, string | null> = {}): LocalState => ({ qsos, settings: settings as Record<string, unknown>, stores });

await t('hash ignores key order', () => assert.equal(hash({ a: 1, b: { c: 2, d: 3 } }), hash({ b: { d: 3, c: 2 }, a: 1 })));
await t('shared settings leave out radio/device settings and secrets', () => {
  const p = publicSettings(S());
  assert.ok(!('rig' in p) && !('baudRate' in p));
  assert.deepEqual(p.uploads, { lotwUser: 'K7STY' });
  assert.deepEqual(secretPaths(S()), { 'uploads.qrzKey': 'secret-1' });
});
await t('each computer\'s sound cards and polling rate stay on it', () => {
  const p = publicSettings(S({ audioByRig: { g90: { in: 'USB Audio Device' } }, pollRate: 'slow' }));
  assert.ok(!('audioByRig' in p) && !('pollRate' in p));
});
await t('a shared setting coming in keeps this device\'s keys', () => {
  assert.deepEqual(withLocalSecrets({ lotwUser: 'N0CALL' }, { qrzKey: 'mine', lotwUser: 'K7STY' }), { lotwUser: 'N0CALL', qrzKey: 'mine' });
});

// Two devices, each logs offline, then they sync through the cloud copy.
await t('QSOs logged on two devices both survive; deletions and edits carry over', () => {
  const shared = [q('a', 'W1AW'), q('b', 'K2ABC')];
  // Mac
  let macMeta = stamp(emptyMeta(), device(shared, S()), 1000);
  const mac2 = device([...shared, q('m', 'VE3XYZ', '2026-12-21T10:00:00Z')], S());
  macMeta = stamp(macMeta, mac2, 2000);
  const macDoc = localDoc(macMeta, mac2, 2000, 'Mac');
  // Phone: same start, logs one, deletes b, edits a
  let phMeta = stamp(emptyMeta(), device(shared, S()), 1000);
  const ph2 = device([{ ...q('a', 'W1AW'), comment: 'tnx' } as Qso, q('p', 'JA1ABC', '2026-12-21T09:00:00Z')], S());
  phMeta = stamp(phMeta, ph2, 3000);
  const phDoc = localDoc(phMeta, ph2, 3000, 'Phone');
  const merged = merge(macDoc, phDoc);
  const onMac = applyMerged(mac2, merged);
  assert.deepEqual(onMac.qsos.map((x) => x.id), ['a', 'p', 'm']);
  assert.equal((onMac.qsos[0] as Qso & { comment?: string }).comment, 'tnx');
  assert.deepEqual([onMac.added, onMac.changed, onMac.removed], [1, 1, 1]);
  // After applying, nothing looks like a local change.
  const after = metaFromMerged(merged, null, macMeta);
  const again = stamp(after, device(onMac.qsos, S()), 9999);
  assert.ok(Object.values(again.qsos).every((x) => x.mod < 9999));
});
await t('newest setting wins, device settings untouched', () => {
  const a = device([], S({ myCall: 'K7STY' })), b = device([], S({ myCall: 'K7STY/P', rig: 'g90' }));
  const da = localDoc(stamp(emptyMeta(), a, 1000), a, 1000, 'A');
  const db = localDoc(stamp(emptyMeta(), b, 2000), b, 2000, 'B');
  const r = applyMerged(a, merge(da, db));
  assert.equal(r.settings.myCall, 'K7STY/P');
  assert.ok(!('rig' in r.settings));
});
await t('uploads from both devices are joined', () => {
  assert.deepEqual(JSON.parse(unionStore('{"qrz":["a"],"lotw":[]}', '{"qrz":["b"],"lotw":["c"]}')), { qrz: ['a', 'b'], lotw: ['c'] });
  assert.deepEqual(JSON.parse(unionStore('{"since":"2026-12-01","keys":["x"]}', '{"since":"2026-12-10","keys":["y"]}')), { since: '2026-12-10', keys: ['x', 'y'] });
});
await t('deleted QSO isn\'t brought back by an older copy', () => {
  const m1 = stamp(emptyMeta(), device([q('a', 'W1AW')], S()), 1000);
  const m2 = stamp(m1, device([], S()), 2000);
  const mine = localDoc(m2, device([], S()), 2000, 'A');
  const old = localDoc(m1, device([q('a', 'W1AW')], S()), 1000, 'B');
  assert.ok(merge(mine, old).qsos.a.del);
});
await t('passphrase seals and unseals; a wrong one is refused', async () => {
  const s = await seal({ 'uploads.qrzKey': { v: 'abc', mod: 1 } }, 'correct horse');
  assert.ok(!s.data.includes('abc'));
  assert.deepEqual(await unseal(s, 'correct horse'), { 'uploads.qrzKey': { v: 'abc', mod: 1 } });
  await assert.rejects(() => unseal(s, 'wrong'), /Wrong passphrase/);
});
if (fails) process.exit(1);
