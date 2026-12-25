// FlexRadio over its network API, against the simulator.
import assert from 'node:assert/strict';
import { FlexRadio, parseKv } from '../src/radio/flex';
import { SimFlexTransport } from '../src/transport/sim-flex';
import { isNetRig, NET_PORTS, RIG_MODELS } from '../src/settings';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

await t('settings: a network radio on port 4992', () => {
  assert.ok(isNetRig('flex')); assert.equal(NET_PORTS.flex, 4992); assert.ok(RIG_MODELS.some((r) => r.id === 'flex'));
  assert.deepEqual(parseKv('slice 0 RF_frequency=14.074000 mode=DIGU tx=1'), { RF_frequency: '14.074000', mode: 'DIGU', tx: '1' });
});

await t('connects, follows the transmit slice, tunes, changes mode, keys, sets power', async () => {
  const sim = new SimFlexTransport();
  const r = new FlexRadio(sim, { maxW: 100 });
  await r.connect(); await sleep(20);
  assert.equal(r.state.connected, true);
  assert.equal(r.state.freqHz, 14_074_000);
  assert.equal(r.state.mode, 'USB');
  assert.match(r.state.model, /FLEX-6600/);
  assert.equal(r.state.powerW, 50);
  await r.setFrequency(7_078_000); await sleep(10); assert.equal(sim.freq, 7.078);
  await r.setMode('DATA-U'); await sleep(10); assert.equal(sim.mode, 'DIGU');
  await sleep(600); assert.equal(r.state.mode, 'DATA-U'); assert.equal(r.state.freqHz, 7_078_000);
  await r.setPtt(true); await sleep(10); assert.equal(sim.xmit, 1); assert.equal(r.state.tx, true);
  await r.setPtt(false); await sleep(10); assert.equal(r.state.tx, false);
  await r.setPower(25); assert.equal(sim.rfpower, 25);
  await r.tune(); assert.equal(sim.atu, 1);
  await r.setControl!('tunecarrier', 1); assert.equal(sim.tuneCarrier, 1);
  await r.disconnect();
});

await t('CW through CWX (spaces sent as 0x7F), speed', async () => {
  const sim = new SimFlexTransport();
  const r = new FlexRadio(sim);
  await r.connect();
  await r.setKeySpeed(24); assert.equal(sim.wpm, 24);
  await r.sendCw!('cq pota de n0call');
  assert.equal(sim.cw[0], 'CQ POTA DE N0CALL');
  assert.ok(sim.log.some((c) => c.includes('\x7f')));
  await r.disconnect();
});

await t('no slice open: a clear message, not a crash', async () => {
  const sim = Object.assign(new SimFlexTransport(), { noSlice: true });
  const r = new FlexRadio(sim);
  await r.connect();
  await assert.rejects(r.setFrequency(14_074_000), /No slice/);
  await r.disconnect();
});

await t('no radio there: says so', async () => {
  const silent = new SimFlexTransport();
  silent.open = async () => { /* says nothing */ };
  const r = new FlexRadio(silent);
  const t0 = Date.now();
  await assert.rejects(r.connect(), /No answer from a FlexRadio/);
  assert.ok(Date.now() - t0 < 6000);
});

console.log(fails ? `${fails} FAILED` : 'All FlexRadio tests passed');
process.exit(fails ? 1 : 0);
