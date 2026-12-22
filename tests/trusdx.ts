// (tr)uSDX driver against the simulated radio: connect, frequency, modes, PTT, and only commands it knows.
import { TrUsdx } from '../src/radio/trusdx';
import { SimTrUsdxTransport } from '../src/transport/sim-trusdx';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const sim = new SimTrUsdxTransport();
  const rig = new TrUsdx(sim, { pollMs: 40 });
  await rig.connect();
  await sleep(200);
  ok(rig.state.connected && rig.state.model === '(tr)uSDX', 'connects and names the radio');
  ok(rig.state.freqHz === 7_074_000 && rig.state.mode === 'USB', 'reads frequency and mode from IF');
  await rig.setFrequency(14_030_000);
  await rig.setMode('CW');
  await sleep(600);
  ok(sim.fa === 14_030_000 && sim.mode === '3' && rig.state.mode === 'CW', 'sets frequency and CW');
  await rig.setMode('DATA-U');
  await sleep(600);
  ok(sim.mode === '2' && rig.state.mode === 'DATA-U', 'data mode is USB, shown as DATA-U');
  await rig.setPtt(true);
  await sleep(150);
  ok(sim.tx === 1 && rig.state.tx, 'TX');
  await rig.setPtt(false);
  await sleep(150);
  ok(sim.tx === 0 && !rig.state.tx, 'RX');
  ok(rig.caps.bands!.join(',') === '80,60,40,30,20,17,15,12,10' && !rig.caps.hasCwTextSend && !rig.caps.hasTuner, 'bands 80–10 m; no CAT CW text or tuner');
  let threw = false;
  try { await rig.sendCw('CQ'); } catch { threw = true; }
  ok(threw, 'CW text over CAT is refused with a message');
  ok(sim.unknown.length === 0, `only commands it knows (unknown: ${sim.unknown.join(',') || 'none'})`);
  await rig.disconnect();
  if (failed) { console.log(`${failed} failed`); process.exit(1); }
  console.log('All (tr)uSDX tests passed');
})();
