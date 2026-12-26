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
  ok(sim.mode === 0x01 && sim.data === 1 && rig.state.mode === 'DATA-U', `DATA-U is U-D (command 0x26)${tag}`);
  await rig.setMode('USB');
  ok(sim.mode === 0x01 && sim.data === 0 && rig.state.mode === 'USB', `USB turns the data mode off${tag}`);
  await rig.setMode('DATA-L');
  ok(sim.mode === 0x00 && sim.data === 1 && rig.state.mode === 'DATA-L', `DATA-L is L-D${tag}`);
  await sleep(1100);
  ok(rig.state.mode === 'DATA-L', `reads back L-D (${rig.state.mode})${tag}`);
  ok(rig.state.freqHz === 14_062_000 && rig.state.sLabel.startsWith('S'), `polls freq + S-meter (${rig.state.sLabel})${tag}`);
  await rig.setPower(20);
  ok(sim.power === 255, `20 W → 255${tag}`);
  await rig.setPtt(true); await sleep(900);
  ok(sim.ptt === 1 && rig.state.poMeter! > 0 && rig.state.swrLabel !== '', `PTT on + TX meters (SWR ${rig.state.swrLabel})${tag}`);
  await rig.setPtt(false);
  ok(sim.ptt === 0, `PTT off${tag}`);
  await rig.tune();
  ok(sim.tuned === 1, `tuner start${tag}`);
  await rig.disconnect();
}

// CW and CW-R go to the radio with command 0x26 (data off), like the other modes.
{
  const sim = new SimG90Transport();
  const rig = new G90(sim, { pollMs: 40 });
  await rig.connect();
  await rig.setMode('DATA-U');
  await rig.setMode('CW-R');
  await sleep(1100);
  ok(sim.mode === 0x07 && sim.data === 0 && rig.state.mode === 'CW-R', 'CW-R from U-D reaches the radio');
  await rig.setMode('CW');
  await sleep(1100);
  ok(sim.mode === 0x03 && rig.state.mode === 'CW', 'CW reaches the radio');
  await rig.disconnect();
}

// Takes U-D / L-D but can't report it: the data mode is kept as set, and USB really turns it off.
{
  const sim = new SimG90Transport();
  sim.noRead26 = true;
  const rig = new G90(sim, { pollMs: 40 });
  await rig.connect();
  await rig.setMode('DATA-U');
  await sleep(1100);
  ok(sim.data === 1 && rig.state.mode === 'DATA-U', 'no 0x26 read: still shows U-D after polling');
  await rig.setMode('USB');
  await sleep(1100);
  ok(sim.data === 0 && rig.state.mode === 'USB', 'no 0x26 read: USB turns U-D off');
  await rig.disconnect();
}

// Older firmware (before 1.8) has no command 0x26: data modes fall back to USB/LSB.
{
  const sim = new SimG90Transport();
  sim.noData26 = true;
  const rig = new G90(sim, { pollMs: 40 });
  await rig.connect();
  await rig.setMode('DATA-U');
  ok(sim.mode === 0x01 && rig.state.mode === 'USB', 'old firmware: DATA-U falls back to USB');
  await sleep(500);
  ok(rig.state.mode === 'USB', 'old firmware: reads USB');
  // AGC codes; no Split or Compressor buttons (the G90 answers OK but ignores them)
  await rig.setControl('agc', 3);
  ok(sim.sw[0x12] === 3 && rig.controls().find((c) => c.id === 'agc')!.options!.find((o) => o.v === 3)!.label === 'Auto', 'AGC 3 is Auto');
  ok(!rig.controls().some((c) => c.id === 'comp' || c.id === 'split'), 'no Split or Compressor buttons on the G90');
  ok(!rig.controls().some((c) => c.group === 'CW'), 'no CW controls outside CW');
  await rig.setControl('sql', 50); await rig.setControl('atu', 1);
  ok(sim.sql === 128 && sim.atu === 1, 'squelch and ATU sent');
  const sv = await rig.readControls();
  ok(sv.sql === 50 && sv.atu === 1, 'squelch and ATU read back');
  await rig.setMode('CW'); await sleep(400);
  ok(rig.controls().filter((c) => c.group === 'CW').length === 2, 'CW mode: Speed and Pitch');
  await rig.setControl('wpm', 20); await rig.setControl('pitch', 600);
  ok(sim.keySpd === Math.round((14 / 42) * 255) && sim.pitch === Math.round((300 / 600) * 255), 'CW speed and pitch sent with Icom scaling');
  const cv = await rig.readControls();
  ok(cv.wpm === 20 && cv.pitch === 600, `CW speed and pitch read back (${cv.wpm}, ${cv.pitch})`);
  await rig.disconnect();
}

console.log(failed ? `\n${failed} FAILED` : '\nAll G90 tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
