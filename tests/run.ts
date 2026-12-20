// Driver tests against the simulated FT-710.  Run: npm test
import { Ft710, cwDurationMs, sanitizeCw, sMeterLabel } from '../src/radio/ft710';
import { SimFt710Transport } from '../src/transport/sim-ft710';

let failed = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failed++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const sim = new SimFt710Transport();
const rig = new Ft710(sim, { pollMs: 50 });
await rig.connect();
ok(rig.state.connected, 'connects');
ok(rig.state.model === 'FT-710', `model detected (${rig.state.model})`);
ok(rig.state.freqHz === 14_074_000, `reads frequency (${rig.state.freqHz})`);
ok(rig.state.mode === 'DATA-U', `reads mode (${rig.state.mode})`);
ok(rig.state.powerW === 50, 'reads power');

await rig.setFrequency(7_030_500);
await sleep(30);
ok(sim.fa === 7_030_500, 'sets frequency (FA)');
await rig.setMode('CW');
await sleep(30);
ok(sim.mode === '3', 'sets CW mode (MD03)');
await sleep(400);
ok(rig.state.freqHz === 7_030_500 && rig.state.mode === 'CW', 'poll reflects new freq/mode');
ok(rig.state.sMeter !== null && rig.state.sLabel.startsWith('S'), `S-meter polled (${rig.state.sLabel})`);

await rig.setPower(120);
await sleep(30);
ok(sim.pc === 100, 'clamps power to 100 W');
await rig.setPtt(true);
await sleep(300);
ok(sim.tx === 1 && rig.state.tx, 'PTT on');
ok(rig.state.poMeter !== null && rig.state.swrLabel !== '', `TX meters polled (SWR ${rig.state.swrLabel})`);
await rig.setPtt(false);
await sleep(30);
ok(sim.tx === 0, 'PTT off');

await rig.selectVfo('B');
await sleep(100);
ok(rig.state.vfo === 'B' && rig.state.freqHz === 7_074_000, 'VFO B select reads FB');
await rig.setFrequency(7_040_000);
await sleep(30);
ok(sim.fb === 7_040_000 && sim.fa === 7_030_500, 'sets VFO B without touching A');
await rig.selectVfo('A');

ok(sanitizeCw('cq pota de k7abc!') === 'CQ POTA DE K7ABC', 'sanitises CW text');
ok(Math.abs(cwDurationMs('PARIS ', 20) - 3000) < 1, 'PARIS timing = 50 units');
await rig.setKeySpeed(60);
let cwErr = '';
await rig.setMode('USB');
await sleep(300);
await rig.sendCw('TEST').catch((e) => { cwErr = e.message; });
ok(/CW mode/.test(cwErr), 'refuses keyboard CW outside CW mode');
await rig.setMode('CW');
await sleep(300);
await rig.sendCw('CQ POTA K7ABC K-1234');
ok(sim.played[0] === 'CQ POTA K7ABC K-1234' && sim.bkin, 'keyboard CW: KM text + "}" end mark, KY(5+n), BK-IN on');
sim.textMemory = false;
cwErr = '';
await rig.sendCw('TEST').catch((e) => { cwErr = e.message; });
ok(/set CW memory \d to TEXT/.test(cwErr), 'explains a refused KM (memory not set to TEXT)');
sim.textMemory = true;
const long = 'TU 73 '.repeat(15);
const p = rig.sendCw(long);
await sleep(50);
rig.stopCw();
await p;
ok(sim.played.length === 2 && sim.played[1].length <= 49, 'long text chunked to 49 chars and stoppable');

ok(sMeterLabel(0) === 'S0' && sMeterLabel(130) === 'S9' && sMeterLabel(255) === 'S9+60', 'S-meter scale');

await rig.disconnect();
ok(!rig.state.connected, 'disconnects');
console.log(failed ? `\n${failed} FAILED` : '\nAll tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
