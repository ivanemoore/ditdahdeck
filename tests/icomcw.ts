// Icom CW over CI-V (IC-705 and friends): break-in, pitch, keyer text when the buffer is full, voice memories.
import assert from 'node:assert/strict';
import { Icom, icomCwChunks, icomModel, icomPitchHz, sanitizeIcomCw } from '../src/radio/icom';
import { SimG90Transport } from '../src/transport/sim-g90';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

await t('chunks of up to 30 characters, split between words', () => {
  const c = icomCwChunks('CQ POTA CQ POTA DE N0CALL N0CALL K7STY K7STY K');
  assert.ok(c.every((x) => x.length <= 30));
  assert.equal(c.join(''), 'CQ POTA CQ POTA DE N0CALL N0CALL K7STY K7STY K');
  assert.deepEqual(icomCwChunks('X'.repeat(45)).map((x) => x.length), [30, 15]);
  assert.equal(sanitizeIcomCw('cq de k7sty <bt> 5nn;'), 'CQ DE K7STY BT 5NN');
  assert.equal(icomPitchHz(0), 300); assert.equal(icomPitchHz(255), 900); assert.equal(icomPitchHz(128), 600);
});

await t('IC-705: reads the pitch, turns break-in on, waits while the keyer buffer is full', async () => {
  const sim = Object.assign(new SimG90Transport(), { address: 0xa4, cwBusy: 3 });
  const notes: string[] = [];
  const r = new Icom(sim, icomModel('ic705')!, { address: 0xa4 });
  r.onLog = (d, s) => { if (d === 'info') notes.push(s); };
  await r.connect();
  assert.equal(r.state.cwPitchHz, 600);
  await r.sendCw!('cq pota de k7sty k7sty k7sty pse k');
  assert.equal(sim.sw[0x47], 1);
  assert.ok(notes.some((n) => /break-in/.test(n)));
  assert.equal(sim.cw.join(''), 'CQ POTA DE K7STY K7STY K7STY PSE K');
  await r.setCwPitch!(700);
  assert.equal(icomPitchHz(sim.pitch), 700);
  await r.disconnect();
});

await t('voice memories: IC-705 plays T1–T8 over CI-V, the IC-7100 says it can\'t', async () => {
  const sim = Object.assign(new SimG90Transport(), { address: 0xa4 });
  const r = new Icom(sim, icomModel('ic705')!, { address: 0xa4 });
  await r.connect();
  await r.playVoice!(3); await r.stopVoice!();
  assert.deepEqual(sim.voice, [3, 0]);
  await assert.rejects(r.playVoice!(9), /T1–T8/);
  await r.disconnect();
  const s2 = Object.assign(new SimG90Transport(), { address: 0x88 });
  const r2 = new Icom(s2, icomModel('ic7100')!, { address: 0x88 });
  await r2.connect();
  await assert.rejects(r2.playVoice!(1), /can't be played/);
  await r2.disconnect();
});

await t('break-in in the rig panel', async () => {
  const sim = Object.assign(new SimG90Transport(), { address: 0x94 });
  const r = new Icom(sim, icomModel('ic7300')!, { address: 0x94 });
  await r.connect();
  assert.ok(r.controls!().some((c) => c.id === 'bkin'));
  await r.setControl!('bkin', 2);
  assert.equal((await r.readControls!()).bkin, 2);
  await r.disconnect();
});

console.log(fails ? `${fails} FAILED` : 'All Icom CW tests passed');
process.exit(fails ? 1 : 0);
