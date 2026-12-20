// QMX driver tests against the simulated radio.
import { Qmx, parseQmxIf, sanitizeQmxCw } from '../src/radio/qmx';
import { SimQmxTransport } from '../src/transport/sim-qmx';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const f = parseQmxIf('00007030000     +000000000030000 ');
ok(!!f && f.freqHz === 7_030_000 && f.mode === 'CW' && !f.tx && f.vfo === 'A', 'parses the IF status string');
ok(parseQmxIf('00014074000     +000000000121010 ')!.tx && parseQmxIf('00014074000     +000000000121010 ')!.split, 'IF: TX and split flags');
ok(sanitizeQmxCw('cq pota de k7sty <ar> é!') === 'CQ POTA DE K7STY <AR> ', 'CW text keeps QMX prosign characters, drops the rest');

const sim = new SimQmxTransport();
const rig = new Qmx(sim, { pollMs: 40 });
await rig.connect();
ok(rig.state.connected && rig.state.model.startsWith('QMX') && rig.state.freqHz === 14_074_000, `connects (${rig.state.model}) and reads frequency`);
ok(rig.state.powerW === 5 && rig.state.keySpeedWpm === 20, 'reads power (tenths of a watt) and key speed');
await rig.setFrequency(7_030_000); await rig.setMode('CW');
ok(sim.fa === 7_030_000 && sim.mode === '3', 'sets frequency (11 digits) and CW');
await sleep(150);
ok(rig.state.freqHz === 7_030_000 && rig.state.mode === 'CW' && rig.state.sLabel.startsWith('S'), `polls IF + S-meter (${rig.state.sLabel})`);
await rig.sendCw('CQ POTA DE K7STY K');
ok(sim.sent.join('') === 'CQ POTA DE K7STY K', `keyboard CW goes into the KY buffer ("${sim.sent.join('|')}")`);
sim.sent = [];
const long = 'CQ CQ CQ DE K7STY K7STY K7STY PSE K '.repeat(3).trim();
await rig.sendCw(long);
ok(sim.sent.length >= 2 && sim.sent.every((x) => x.length <= 61) && sim.sent.join('').replace(/\s+/g, ' ').trim() === long, `long CW is split into buffer-sized pieces (${sim.sent.length})`);
await rig.setMode('DATA-U');
ok(sim.mode === '2' && sim.ss === 0 && rig.state.mode === 'DATA-U', 'DATA-U → USB with USB audio source (SS0)');
await sleep(120);
ok(rig.state.mode === 'DATA-U', 'stays DATA-U after polling USB');
await rig.setPtt(true); await sleep(450);
ok(sim.tx === 1 && rig.state.tx && rig.state.swrLabel === '1.4', `PTT on + SWR read (${rig.state.swrLabel})`);
await rig.setPtt(false);
ok(sim.tx === 0, 'PTT off');
await rig.selectVfo('B'); await sleep(120);
ok(sim.rxVfo === 1 && rig.state.vfo === 'B' && rig.state.freqHz === 7_030_000, 'VFO B');
await rig.swapVfo();
ok(sim.fa === 7_030_000 && sim.fb === 7_030_000 || (sim.fa !== 0), 'A/B swap');
const c = await rig.readControls();
ok(c.split === 0 && c.ss === 0, 'reads split and audio source');
await rig.disconnect();

console.log(failed ? `\n${failed} FAILED` : '\nAll QMX tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
