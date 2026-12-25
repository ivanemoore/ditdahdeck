// Kenwood and Elecraft radios on the Kenwood driver, against the simulator.
import assert from 'node:assert/strict';
import { elecraftFromOm, Kenwood, KENWOOD_MODELS, kenwoodS, kyCommand } from '../src/radio/kenwood';
import { SimKenwoodTransport } from '../src/transport/sim-kenwood';
import { RIG_MODELS } from '../src/settings';
import { RECOMMENDED_POWER } from '../src/rigauto';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

await t('every model has a settings entry, a note and starting powers within its range', () => {
  for (const m of Object.values(KENWOOD_MODELS)) {
    const r = RIG_MODELS.find((x) => x.id === m.id);
    assert.ok(r, m.id); assert.equal(r!.label, m.label);
    assert.ok(m.note.length > 40);
    const p = RECOMMENDED_POWER[m.id]!;
    assert.ok(p, m.id);
    for (const w of Object.values(p)) assert.ok(w <= m.maxW, `${m.id} ${w}`);
  }
});

await t('KY: each radio\'s format', () => {
  assert.equal(kyCommand('space', 'CQ POTA'), 'KY CQ POTA;');
  assert.equal(kyCommand('ky2', 'CQ'), 'KY2CQ;');
  assert.equal(kyCommand('right', 'CQ'), `KY ${' '.repeat(22)}CQ;`);
  assert.equal(kyCommand('pad', 'CQ'), `KY CQ${' '.repeat(22)};`);
  assert.equal(kyCommand('space', 'X'.repeat(30)).length, 'KY ;'.length + 24);
});

await t('S-meter scales', () => {
  assert.equal(kenwoodS(KENWOOD_MODELS.ts590, 15).sLabel, 'S9');
  assert.equal(kenwoodS(KENWOOD_MODELS.ts590, 0).sLabel, 'S0');
  assert.equal(kenwoodS(KENWOOD_MODELS.ts590, 30).sLabel, 'S9+60');
  assert.equal(kenwoodS(KENWOOD_MODELS.ts480, 11).sLabel, 'S9');
  assert.equal(kenwoodS(KENWOOD_MODELS.k3, 6).sLabel, 'S9');
});

await t('Elecraft model from OM', () => {
  assert.equal(elecraftFromOm('OM AP-------01;'), 'kx2');
  assert.equal(elecraftFromOm('OM AP-------02;'), 'kx3');
  assert.equal(elecraftFromOm('OM AP----R--00;'), 'k3');
  assert.equal(elecraftFromOm('OM AP-------00;', true), 'k4');
});

await t('TS-590SG: label from ID, frequency, DATA-U as USB + DA1, data PTT (TX1), power, tuner', async () => {
  const sim = new SimKenwoodTransport('ts590');
  const r = new Kenwood(sim, { model: 'ts590', pollMs: 30 });
  await r.connect();
  assert.equal(r.state.model, 'Kenwood TS-590SG');
  await r.setFrequency(7_074_000); assert.equal(sim.fa, 7_074_000);
  await r.setMode('DATA-U'); await sleep(10);
  assert.equal(sim.mode, '2'); assert.equal(sim.data, 1);
  await sleep(250); assert.equal(r.state.mode, 'DATA-U');
  await r.setPtt(true); assert.equal(sim.txCmd, 'TX1');
  await r.setPtt(false); assert.equal(sim.tx, 0);
  await r.setMode('USB'); await sleep(10); assert.equal(sim.data, 0);
  await r.setPtt(true); assert.equal(sim.txCmd, 'TX'); await r.setPtt(false);
  await r.setPower(250); await sleep(10); assert.equal(sim.pc, 100);
  await r.tune(); assert.equal(sim.tuned, 'AC111');
  await r.disconnect();
});

await t('TS-990S: OM0 mode letters, TB split, MAIN band only', async () => {
  const sim = new SimKenwoodTransport('ts990');
  const r = new Kenwood(sim, { model: 'ts990', pollMs: 30 });
  await r.connect();
  await r.setMode('DATA-U'); await sleep(10); assert.equal(sim.mode, 'D');
  await r.setPtt(true); assert.equal(sim.txCmd, 'TX1'); await r.setPtt(false);
  await r.setMode('CW'); await sleep(10); assert.equal(sim.mode, '3');
  await sleep(150); assert.equal(r.state.mode, 'CW');
  await r.setControl!('split', 1); await sleep(10); assert.equal(sim.tb, 1);
  await r.selectVfo('B'); assert.equal(r.state.vfo, 'A');
  await r.setPower(250); await sleep(10); assert.equal(sim.pc, 200);
  await r.disconnect();
});

await t('KX3: DATA A for FT8, RTTY as AFSK A, ATU tap, keyer text waits for room', async () => {
  const sim = new SimKenwoodTransport('kx3');
  const r = new Kenwood(sim, { model: 'kx3', pollMs: 30 });
  await r.connect();
  await r.setMode('DATA-U'); await sleep(10);
  assert.equal(sim.mode, '6'); assert.equal(sim.dt, 0);
  await sleep(200); assert.equal(r.state.mode, 'DATA-U');
  await r.setPtt(true); assert.equal(sim.txCmd, 'TX'); await r.setPtt(false);
  await r.setMode('RTTY'); await sleep(10); assert.equal(sim.dt, 1);
  await r.tune(); assert.equal(sim.tuned, 'SWT44');
  await r.setPower(20); await sleep(10); assert.equal(sim.pc, 15);
  await r.setMode('CW'); await sleep(250);
  assert.equal(r.state.mode, 'CW');
  sim.fillKy(2);
  await r.sendCw('cq pota de n0call n0call k and some more text');
  assert.ok(sim.sent.length >= 2, String(sim.sent.length));
  assert.ok(sim.sent.every((s) => s.length <= 24));
  assert.equal(sim.sent.join('').replace(/\s+/g, ' ').trim(), 'CQ POTA DE N0CALL N0CALL K AND SOME MORE TEXT');
  await r.disconnect();
});

await t('K3S label from OM; K4 ATU command; KX2 band list', async () => {
  const sim = new SimKenwoodTransport('k3');
  const r = new Kenwood(sim, { model: 'k3', pollMs: 30 });
  await r.connect(); assert.equal(r.state.model, 'Elecraft K3S'); await r.disconnect();
  const k4 = new SimKenwoodTransport('k4');
  const r4 = new Kenwood(k4, { model: 'k4', pollMs: 30 });
  await r4.connect(); await r4.tune(); assert.equal(k4.tuned, 'SW40'); await r4.disconnect();
  assert.ok(!new Kenwood(new SimKenwoodTransport('kx2'), { model: 'kx2' }).caps.bands!.includes('160'));
});

await t('TS-480: no data mode (DATA-U is USB), mismatch note for another radio', async () => {
  const sim = new SimKenwoodTransport('ts480', '021');
  const r = new Kenwood(sim, { model: 'ts480', pollMs: 30 });
  const notes: string[] = []; r.onLog = (d, s) => { if (d === 'info') notes.push(s); };
  await r.connect();
  assert.ok(notes.some((n) => /answered ID 021/.test(n)));
  await r.setMode('DATA-U'); await sleep(10); assert.equal(sim.mode, '2');
  await sleep(200); assert.equal(r.state.mode, 'DATA-U');
  await r.setPtt(true); assert.equal(sim.txCmd, 'TX'); await r.setPtt(false);
  await r.disconnect();
});

console.log(fails ? `${fails} FAILED` : 'All Kenwood/Elecraft tests passed');
process.exit(fails ? 1 : 0);
