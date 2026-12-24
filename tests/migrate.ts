import assert from 'node:assert/strict';
const mem = new Map<string, string>();
const ls = { get length() { return mem.size; }, key: (i: number) => [...mem.keys()][i] ?? null, getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
(globalThis as unknown as { localStorage: unknown }).localStorage = undefined;
const { migrateKeys } = await import('../src/migrate');
let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
t('old keys move to the new names', () => {
  mem.set('rigdeck.settings.v1', '{"a":1}'); mem.set('rigdeck.log.v1', '[1]'); mem.set('other', 'x');
  assert.equal(migrateKeys(ls), 2);
  assert.equal(mem.get('ditdahdeck.settings.v1'), '{"a":1}'); assert.equal(mem.get('ditdahdeck.log.v1'), '[1]');
  assert.ok(!mem.has('rigdeck.settings.v1')); assert.equal(mem.get('other'), 'x');
});
t('a newer value under the new name is kept', () => {
  mem.set('rigdeck.cab.v1', 'old'); mem.set('ditdahdeck.cab.v1', 'new');
  migrateKeys(ls);
  assert.equal(mem.get('ditdahdeck.cab.v1'), 'new'); assert.ok(!mem.has('rigdeck.cab.v1'));
});
t('nothing to do the second time', () => assert.equal(migrateKeys(ls), 0));
if (fails) process.exit(1);
