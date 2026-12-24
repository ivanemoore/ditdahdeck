import assert from 'node:assert/strict';
import { checkForUpdate, compareVersions } from '../src/update';

let fails = 0;
const t = async (name: string, fn: () => void | Promise<void>) => {
  try { await fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, (e as Error).message); }
};
const fake = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

await t('compares numerically', () => {
  assert.equal(compareVersions('0.50.10', '0.50.9'), 1);
  assert.equal(compareVersions('0.50.0', '0.50'), 0);
  assert.equal(compareVersions('v1.0.0', '0.99.99'), 1);
  assert.equal(compareVersions('0.49.4', '0.50.0'), -1);
  assert.equal(compareVersions('1.0.0-beta.1', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0-beta.2', '1.0.0-beta.1'), 1);
  assert.equal(compareVersions('1.0.0-beta.10', '1.0.0-beta.9'), 1);
  assert.equal(compareVersions('1.0.0-beta.1', '0.52.2'), 1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
});
await t('reports a newer version', async () => {
  assert.equal((await checkForUpdate('0.49.4', '', fake({ version: '0.50.0' })))?.version, '0.50.0');
});
await t('quiet when current, dismissed, or failing', async () => {
  assert.equal(await checkForUpdate('0.50.0', '', fake({ version: '0.50.0' })), null);
  assert.equal(await checkForUpdate('0.49.0', '0.50.0', fake({ version: '0.50.0' })), null);
  assert.equal(await checkForUpdate('0.49.0', '', fake({}, false)), null);
  assert.equal(await checkForUpdate('0.49.0', '', (async () => { throw new Error('offline'); }) as unknown as typeof fetch), null);
});
if (fails) process.exit(1);
