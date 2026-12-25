// Updating from beta.2: settings saved by the old version load with the new parts filled in, and the "updated" bar
// shows once (and not on a fresh install).
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage;
const bars: string[] = [];
(globalThis as unknown as { document: unknown }).document = {
  getElementById: () => null,
  createElement: () => ({ addEventListener() { /* */ }, remove() { /* */ }, set innerHTML(v: string) { bars.push(v); } }),
  body: { append() { /* */ } },
};

const { defaults, load, RIG_MODELS } = await import('../src/settings');
const { noticeUpdated } = await import('../src/ui/updatebar');

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

await t('every radio beta.2 knew is still in the list', () => {
  for (const id of ['ft710', 'ft891', 'ft991', 'ftdx10', 'ftdx101d', 'ftdx101mp', 'ftx1', 'ft817', 'ft857', 'ft897', 'g90', 'x6100', 'x6200', 'g106', 'x5105', 'qmx', 'trusdx', 'ic7300', 'ic705', 'ic7610', 'ic9700', 'ic7100', 'rigctld', 'flrig', 'manual']) {
    assert.ok(RIG_MODELS.some((r) => r.id === id), id);
  }
});

await t('beta.2 settings load: kept as they were, new parts filled in', () => {
  const old = JSON.parse(JSON.stringify(defaults())) as Record<string, any>;
  old.myCall = 'K7STY'; old.myGrid = 'DM43cf'; old.rig = 'g90'; old.baudRate = 19200; old.setupDone = true;
  old.ft8.txHz = 1234; old.ft8.other = 'WSPR';
  delete old.ft8.js8; delete old.ft8.wfLabels; delete old.netRig; delete old.civAddr;
  old.profiles = [{ name: 'Park', rig: 'qmx', baudRate: 38400, stopBits: 1, cwSlot: 1, ft8Input: '', ft8Output: '', ft8Level: 0.3, cqMod: 'AUTO', vkSource: 'auto' }];
  store.set('ditdahdeck.settings.v1', JSON.stringify(old));
  const s = load();
  assert.equal(s.myCall, 'K7STY'); assert.equal(s.rig, 'g90'); assert.equal(s.baudRate, 19200);
  assert.equal(s.ft8.txHz, 1234); assert.equal(s.ft8.other, 'WSPR');
  assert.equal(s.ft8.js8, undefined); // made with its defaults the first time JS8 opens
  assert.equal(typeof s.ft8.level, 'number');
  assert.equal(s.profiles?.[0]?.rig, 'qmx');
});

await t('a radio this version doesn\'t know falls back to the FT-710 instead of breaking', () => {
  store.set('ditdahdeck.settings.v1', JSON.stringify({ ...defaults(), rig: 'ts2000' }));
  assert.equal(load().rig, 'ft710');
});

await t('"Updated" bar: not on a fresh install, once after an update, not when going back', () => {
  store.delete('ditdahdeck.lastVersion'); bars.length = 0;
  assert.equal(noticeUpdated('1.0.0-beta.3', false), false); // fresh install
  assert.equal(noticeUpdated('1.0.0-beta.3', true), false);  // same version again
  store.delete('ditdahdeck.lastVersion');
  assert.equal(noticeUpdated('1.0.0-beta.3', true), true);   // beta.2 (which noted nothing) → beta.3
  assert.match(bars[0], /Updated to DitDahDeck 1\.0\.0-beta\.3\./);
  assert.equal(noticeUpdated('1.0.0-beta.4', true), true);
  assert.match(bars[1], /from 1\.0\.0-beta\.3/);
  assert.equal(noticeUpdated('1.0.0-beta.3', true), false);  // going back
});

await t('the not-yet-confirmed radio notice: once per radio, never for the FT-710, G90 or a simulator', async () => {
  const { needsRadioNotice, showRadioNotice } = await import('../src/ui/radionotice');
  assert.equal(needsRadioNotice('ft710', 'USB serial'), false);
  assert.equal(needsRadioNotice('ts590', 'Simulated Kenwood TS-590S / TS-590SG'), false);
  assert.equal(needsRadioNotice('ts590', 'USB serial'), true);
  bars.length = 0;
  showRadioNotice('ts590', 'Kenwood TS-590S / TS-590SG');
  assert.match(bars[0], /hasn't been confirmed on real hardware/);
  assert.equal(needsRadioNotice('ts590', 'USB serial'), false);
  assert.equal(needsRadioNotice('kx3', 'USB serial'), true);
});

console.log(fails ? `${fails} FAILED` : 'All upgrade tests passed');
process.exit(fails ? 1 : 0);
