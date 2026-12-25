// More Yaesu and Xiegu radios: the model table on the FT-710 driver, the FT-817 family's binary CAT,
// and the Xiegu models on the G90 driver.
import assert from 'node:assert/strict';
import { Ft710 } from '../src/radio/ft710';
import { formatFtx1Power, parseFtx1Power, YAESU_MODELS } from '../src/radio/yaesu-models';
import { bcd4ToFreq, Ft817, ft817Mode, ft817SLabel, freqToBcd4 } from '../src/radio/ft817';
import { G90, XIEGU_MODELS } from '../src/radio/g90';
import { SimFt710Transport } from '../src/transport/sim-ft710';
import { SimFt817Transport } from '../src/transport/sim-ft817';
import { SimG90Transport } from '../src/transport/sim-g90';
import { RIG_MODELS } from '../src/settings';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

await t('every model has a settings entry', () => {
  for (const id of [...Object.keys(YAESU_MODELS), ...Object.keys(XIEGU_MODELS), 'ft817', 'ft857', 'ft897']) assert.ok(RIG_MODELS.some((r) => r.id === id), id);
});

await t('FT-991: model, bands, FT split, RT/XT and the clarifier offset from IF', async () => {
  const sim = Object.assign(new SimFt710Transport(), { id: '0670' });
  const r = new Ft710(sim, { model: YAESU_MODELS.ft991, pollMs: 30 });
  await r.connect();
  assert.equal(r.state.model, 'FT-991 / FT-991A');
  assert.ok(r.caps.bands!.includes('2') && r.caps.bands!.includes('70c'));
  await r.setControl!('split', 1); assert.equal(sim.ft, 1);
  await r.setControl!('rit', 1); assert.equal(sim.rt, 1);
  await r.setControl!('clar', -250); await sleep(20); assert.equal(sim.clar, -250);
  const c = await r.readControls!();
  assert.equal(c.split, 1); assert.equal(c.rit, 1); assert.equal(c.clar, -250);
  await r.setControl!('clar', 0); assert.equal(sim.clar, 0);
  assert.ok(!r.controls!().some((x) => x.id === 'width'), 'no FT-710 width table');
  await r.tune(); // AC002 (the sim ignores it)
  await assert.rejects(r.selectVfo('B'), /VFO-A/);
  await r.disconnect();
});

await t('FT-891: no RIT/XIT switches (offset only), ST split, mismatch note when the radio is something else', async () => {
  const sim = new SimFt710Transport(); // answers ID0800 (an FT-710)
  const r = new Ft710(sim, { model: YAESU_MODELS.ft891, pollMs: 30 });
  const logs: string[] = []; r.onLog = (_d, m) => logs.push(m);
  await r.connect();
  assert.ok(logs.some((m) => /says it's an FT-710/.test(m)));
  const ids = r.controls!().map((x) => x.id);
  assert.ok(!ids.includes('rit') && ids.includes('clar') && ids.includes('split'));
  await r.setControl!('split', 1); assert.equal(sim.panel.ST, 'ST1');
  await r.disconnect();
});

await t('FTX-1: 5-digit IF channel, Field head power in tenths, SPA-1 noticed', async () => {
  assert.deepEqual(parseFtx1Power('1005'), { head: 1, watts: 5 });
  assert.deepEqual(parseFtx1Power('15.5'), { head: 1, watts: 5.5 });
  assert.deepEqual(parseFtx1Power('2100'), { head: 2, watts: 100 });
  assert.equal(formatFtx1Power(1, 6), 'PC1006;'); assert.equal(formatFtx1Power(1, 2.5), 'PC12.5;'); assert.equal(formatFtx1Power(2, 75), 'PC2075;');
  const sim = Object.assign(new SimFt710Transport(), { id: '0840', ftx1: true, pc: 6, fa: 7_074_000 });
  const r = new Ft710(sim, { model: YAESU_MODELS.ftx1, pollMs: 30 });
  await r.connect();
  assert.equal(r.state.freqHz, 7_074_000); assert.equal(r.state.powerW, 6); assert.equal(r.caps.maxPowerW, 10);
  await r.setPower(2.5); assert.equal(sim.pc, 2.5);
  await r.setPower(50); assert.equal(sim.pc, 10, 'Field head tops out at 10 W');
  await r.disconnect();
  const amp = Object.assign(new SimFt710Transport(), { id: '0840', ftx1: true, ftxHead: 2 as const, pc: 80 });
  const r2 = new Ft710(amp, { model: YAESU_MODELS.ftx1, pollMs: 30 });
  await r2.connect();
  assert.equal(r2.caps.maxPowerW, 100); assert.equal(r2.state.powerW, 80);
  await r2.disconnect();
});

await t('FTDX101MP: 200 W and its power meter', async () => {
  const sim = Object.assign(new SimFt710Transport(), { id: '0682' });
  const r = new Ft710(sim, { model: YAESU_MODELS.ftdx101mp, pollMs: 30 });
  await r.connect();
  await r.setPower(250); assert.equal(sim.pc, 200);
  assert.equal(r.state.model, 'FTDX101MP');
  await r.disconnect();
});

await t('FT-710 unchanged: CF clarifier and width table', async () => {
  const sim = new SimFt710Transport();
  const r = new Ft710(sim, { pollMs: 30 });
  await r.connect();
  assert.equal(r.state.model, 'FT-710');
  assert.ok(r.controls!().some((x) => x.id === 'width'));
  await r.setControl!('rit', 1);
  assert.equal(sim.panel.CF000, 'CF00010000');
  await r.disconnect();
});

await t('FT-817 binary CAT helpers', () => {
  assert.deepEqual(freqToBcd4(14_074_000), [0x01, 0x40, 0x74, 0x00]);
  assert.equal(bcd4ToFreq([0x43, 0x97, 0x00, 0x00]), 439_700_000);
  assert.equal(ft817Mode(0x0a), 'DATA-U'); assert.equal(ft817Mode(0x82), 'CW'); assert.equal(ft817Mode(0x88), 'FM');
  assert.equal(ft817SLabel(9), 'S9'); assert.equal(ft817SLabel(12), 'S9+30');
});

await t('FT-817: connects, tunes, sets mode, keys, reads meters and split', async () => {
  const sim = new SimFt817Transport();
  const r = new Ft817(sim, 'ft817', { pollMs: 30 });
  await r.connect();
  assert.equal(r.state.freqHz, 14_074_000); assert.equal(r.state.mode, 'USB'); assert.equal(r.caps.maxPowerW, 5);
  await r.setFrequency(7_030_000); assert.equal(sim.freq, 7_030_000);
  await r.setMode('DATA-U'); assert.equal(sim.mode, 0x0a);
  await sleep(100); assert.equal(r.state.mode, 'DATA-U');
  await r.setPtt(true); await sleep(120);
  assert.equal(sim.ptt, true); assert.equal(r.state.tx, true); assert.ok((r.state.poMeter ?? 0) > 0);
  await r.setPtt(false); await sleep(120);
  assert.equal(r.state.tx, false); assert.match(r.state.sLabel, /^S\d/);
  await r.setControl('split', 1); await sleep(120); assert.equal(r.state.split, true);
  await r.swapVfo(); assert.equal(r.state.freqHz, 7_030_000 === sim.freq ? 7_030_000 : sim.freq);
  await r.disconnect();
  assert.equal(new Ft817(new SimFt817Transport(), 'ft857').caps.maxPowerW, 100);
});

await t('Xiegu X6100 on the CI-V driver: its power scale, bands and AGC codes', async () => {
  const sim = new SimG90Transport();
  const r = new G90(sim, { model: XIEGU_MODELS.x6100, address: 0x70, pollMs: 30 });
  await r.connect();
  assert.equal(r.state.model, 'Xiegu X6100');
  assert.ok(r.caps.bands!.includes('6')); assert.equal(r.caps.maxPowerW, 10);
  await r.setPower(5); assert.equal((sim as unknown as { power: number }).power, 128);
  const agc = r.controls!().find((c) => c.id === 'agc')!;
  assert.deepEqual(agc.options!.map((o) => o.label), ['Fast', 'Mid', 'Slow']);
  await r.disconnect();
  assert.equal(new G90(new SimG90Transport(), { model: XIEGU_MODELS.x6200 }).caps.maxPowerW, 8);
});

console.log(fails ? `${fails} FAILED` : 'All more-radios tests passed');
process.exit(fails ? 1 : 0);
