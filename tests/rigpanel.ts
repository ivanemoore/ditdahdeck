// Rig panel controls on the FT-710 and G90 simulators.
import { Ft710 } from '../src/radio/ft710';
import { G90 } from '../src/radio/g90';
import { SimFt710Transport } from '../src/transport/sim-ft710';
import { SimG90Transport } from '../src/transport/sim-g90';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const sim = new SimFt710Transport();
const rig = new Ft710(sim, { cwMemorySlot: 5 });
await rig.connect();
await rig.setMode('USB'); await sleep(300);
let v = await rig.readControls();
ok(v.pre === 1 && v.agc === 4 && v.width === 13 && v.shift === 0 && v.nbl === 5 && v.notchf === 1000, 'FT-710 reads preamp, AGC, width, shift, NB level, notch freq');
const ids = rig.controls().map((c) => c.id);
ok(ids.includes('width') && !ids.includes('apf'), 'SSB: width shown, APF hidden');
ok(rig.controls().find((c) => c.id === 'width')!.options![13].label === '2400 Hz', 'SSB width table (13 = 2400 Hz)');
await rig.setControl('width', 20); await rig.setControl('shift', -240); await rig.setControl('nb', 1); await rig.setControl('clar', 120);
await rig.setControl('att', 2); await rig.setControl('notchf', 1500);
await sleep(50);
ok(sim.panel.SH0 === 'SH0020' && sim.panel.IS0 === 'IS00-0240' && sim.panel.NB0 === 'NB01' && sim.panel.CF001 === 'CF001+0120', 'FT-710 sets width SH0020, shift IS00-0240, NB01, clarifier CF001+0120');
ok(sim.panel.RA0 === 'RA02' && sim.panel.BP01 === 'BP01150', 'ATT RA02 and notch BP01150');
v = await rig.readControls();
ok(v.width === 20 && v.shift === -240 && v.clar === 120, 'reads back what was set');
await rig.setControl('clarclr', 0); await sleep(30);
ok(sim.panel.CF001 === 'CF001+0000', 'clarifier clear (RC)');
// RIT/XIT on the FT-710 are the clarifier's RX/TX switches (CF000), not RT/XT.
await rig.setControl('rit', 1); await sleep(30);
ok(sim.panel.CF000 === 'CF00010000', `RIT on: CF00010000 (${sim.panel.CF000})`);
await rig.setControl('xit', 1); await sleep(30);
ok(sim.panel.CF000 === 'CF00011000', `XIT on keeps RIT on: CF00011000 (${sim.panel.CF000})`);
await rig.setControl('rit', 0); await sleep(30);
v = await rig.readControls();
ok(v.rit === 0 && v.xit === 1, 'reads RIT off, XIT on back');
await rig.setControl('xit', 0); await sleep(30);
// The radio's own TX time-out timer (EX030115, FT-710 only).
ok(await rig.readTxTimeout() === 0, 'reads the FT-710 TX time-out timer: off');
await rig.setTxTimeout(3);
ok(sim.panel.EX030115 === 'EX03011503' && await rig.readTxTimeout() === 3, `sets it to 3 minutes: EX03011503 (${sim.panel.EX030115})`);
await rig.setTxTimeout(0);
{ const { YAESU_MODELS } = await import('../src/radio/yaesu-models');
  const other = new Ft710(new SimFt710Transport(), { model: YAESU_MODELS.ftdx10 });
  ok(await other.readTxTimeout() === null, 'other Yaesu models: not touched (their menus are numbered differently)'); }
(globalThis as { __simTunes?: number[] }).__simTunes = [];
await rig.tune(); await sleep(30);
ok((globalThis as { __simTunes?: number[] }).__simTunes?.length === 1, 'Tune sends AC003 (the FT-710 tuner start)');
await sleep(2100);
await rig.setMode('CW'); await sleep(300);
ok(rig.controls().find((c) => c.id === 'width')!.options![10].label === '500 Hz' && rig.controls().some((c) => c.id === 'apf'), 'CW: CW width table and APF');
// CW controls: the radio's keyer, break-in, speed, pitch, break-in delay and monitor.
let cwIds = rig.controls().filter((c) => c.group === 'CW').map((c) => c.id);
ok(cwIds.join() === 'keyer,bkin,wpm,pitch,bkdelay,moni,monil', `CW group in CW mode (${cwIds.join()})`);
v = await rig.readControls();
ok(v.keyer === 1 && v.bkdelay === 200 && v.moni === 0 && v.monil === 50 && v.wpm === rig.state.keySpeedWpm, `reads keyer, BK delay, monitor, speed (${JSON.stringify({ k: v.keyer, d: v.bkdelay, m: v.moni, l: v.monil, w: v.wpm })})`);
await rig.setControl('keyer', 0); await rig.setControl('bkin', 1); await rig.setControl('bkdelay', 450);
await rig.setControl('moni', 1); await rig.setControl('monil', 35); await rig.setControl('wpm', 25); await rig.setControl('pitch', 650);
await sleep(50);
ok(sim.panel.KR === 'KR0' && sim.panel.SD === 'SD0450' && sim.panel.ML0 === 'ML0001' && sim.panel.ML1 === 'ML1035', 'sends KR0, SD0450, ML0001, ML1035');
ok(rig.state.keySpeedWpm === 25 && rig.state.cwPitchHz === 650, 'speed and pitch follow (KS025, KP35)');
await rig.setMode('USB'); await sleep(300);
ok(!rig.controls().some((c) => c.group === 'CW'), 'no CW group outside CW');
await rig.setMode('CW'); await sleep(300);
await rig.playVoice(2); await sleep(30);
ok(sim.panel.PB0 === 'PB02', 'DVS playback PB02');
await rig.disconnect();

for (const echo of [false, true]) {
  const gs = new SimG90Transport(); gs.echo = echo;
  const g = new G90(gs);
  await g.connect();
  const gv = await g.readControls();
  ok(gv.pre === 1 && gv.agc === 3 && gv.nb === 0 && gv.att === 0 && Math.abs(gv.af - 50) <= 1, `G90 reads preamp, AGC, NB, ATT, AF${echo ? ' (bus echo)' : ''}`);
  await g.setControl('nb', 1); await g.setControl('agc', 1); await g.setControl('att', 1); await g.setControl('att', 1); await g.setControl('af', 75);
  ok(gs.sw[0x22] === 1 && gs.sw[0x12] === 1 && gs.att === 1 && Math.abs(gs.af - 191) <= 1, 'G90 sets NB, AGC, ATT (toggle only when it changes), AF');
  await g.disconnect();
}
console.log(failed ? `\n${failed} FAILED` : '\nAll rig panel tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
