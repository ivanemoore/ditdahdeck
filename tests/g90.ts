// G90 / CI-V tests against the simulated radio.
import { G90, civSLabel } from '../src/radio/g90';
import { SimG90Transport } from '../src/transport/sim-g90';
import { bcdToFreq, freqToBcd, bcdToNum, numToBcd2 } from '../src/radio/civ';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

ok(freqToBcd(14_074_000).map((b) => b.toString(16).padStart(2, '0')).join(' ') === '00 40 07 14 00', 'BCD encode 14.074 MHz (LSB first)');
ok(bcdToFreq([0x00, 0x40, 0x07, 0x14, 0x00]) === 14_074_000 && bcdToFreq(freqToBcd(7_030_500)) === 7_030_500, 'BCD round trip');
ok(bcdToNum([0x01, 0x20]) === 120 && numToBcd2(255).join() === [0x02, 0x55].join(), 'level BCD');
ok(civSLabel(0) === 'S0' && civSLabel(120) === 'S9' && civSLabel(241) === 'S9+60', 'Icom S-meter scale');

for (const echo of [false, true]) {
  const sim = new SimG90Transport();
  sim.echo = echo;
  const rig = new G90(sim, { pollMs: 40 });
  await rig.connect();
  const tag = echo ? ' (with bus echo)' : '';
  ok(rig.state.connected && rig.state.model === 'Xiegu G90' && rig.state.freqHz === 7_074_000, `connects, reads frequency${tag}`);
  ok(rig.state.mode === 'USB' && rig.state.powerW === 10, `reads mode and power (${rig.state.powerW} W)${tag}`);
  await rig.setFrequency(14_062_000); await rig.setMode('CW');
  ok(sim.freq === 14_062_000 && sim.mode === 0x03, `sets frequency and CW${tag}`);
  await rig.setMode('DATA-U');
  ok(sim.mode === 0x01 && rig.state.mode === 'USB', `DATA-U maps to USB${tag}`);
  await sleep(350);
  ok(rig.state.freqHz === 14_062_000 && rig.state.sLabel.startsWith('S'), `polls freq + S-meter (${rig.state.sLabel})${tag}`);
  await rig.setPower(20);
  ok(sim.power === 255, `20 W → 255${tag}`);
  await rig.setPtt(true); await sleep(250);
  ok(sim.ptt === 1 && rig.state.poMeter! > 0 && rig.state.swrLabel !== '', `PTT on + TX meters (SWR ${rig.state.swrLabel})${tag}`);
  await rig.setPtt(false);
  ok(sim.ptt === 0, `PTT off${tag}`);
  await rig.tune();
  ok(sim.tuned === 1, `tuner start${tag}`);
  await rig.disconnect();
}

console.log(failed ? `\n${failed} FAILED` : '\nAll G90 tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
