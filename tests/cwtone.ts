// CW by audio tone (cwtone.ts): the keyed tone, and the transmit sequence (mode, dial, PTT, back again).
import { renderCwTone, ToneKeyer, toneDial, toneTxBusy } from '../src/cwtone';
import { keyPattern } from '../src/cwkey';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const rate = 48000;

// ---- The tone ----
const pat = keyPattern('E E', 20); // dit 60 ms, word gap 420, dit 60
const a = renderCwTone(pat, 700, rate);
ok(Math.abs(a.length - Math.ceil(((60 + 420 + 60 + 5) / 1000) * rate)) <= 1, `length follows the pattern (${a.length})`);
const peak = (from: number, to: number) => { let m = 0; for (let i = Math.round(from * rate / 1000); i < Math.round(to * rate / 1000); i++) m = Math.max(m, Math.abs(a[i])); return m; };
ok(peak(20, 50) > 0.79 && peak(20, 50) <= 0.8001, 'full level inside a dit');
ok(peak(80, 470) === 0, 'silent between the dits (word gap)');
ok(Math.abs(a[0]) < 0.01 && peak(0, 1) < 0.2, 'soft start (no click)');
ok(peak(64.5, 65) < 0.1, 'soft end, finished within 5 ms of the element');
// Spectrum check: energy 2 kHz away from the pitch is tiny (shaped edges, a clean sine).
const dft = (hz: number) => { let re = 0, im = 0; for (let i = 0; i < a.length; i++) { re += a[i] * Math.cos(2 * Math.PI * hz * i / rate); im -= a[i] * Math.sin(2 * Math.PI * hz * i / rate); } return Math.hypot(re, im); };
ok(dft(2700) / dft(700) < 0.002, `clean: 2 kHz away is ${(20 * Math.log10(dft(2700) / dft(700))).toFixed(0)} dB down`);
ok(toneDial(7_030_000, 700) === 7_029_300, 'dial 700 Hz below: the carrier lands on 7.030.0');

// ---- The transmit sequence ----
const log: string[] = [];
const radio = { state: { freqHz: 7_030_000, mode: 'CW-R' }, caps: { modes: ['CW', 'CW-R', 'USB', 'DATA-U'] },
  setMode: async (m: string) => { log.push(`mode ${m}`); radio.state.mode = m; },
  setFreq: async (hz: number) => { log.push(`freq ${hz}`); radio.state.freqHz = hz; },
  setPtt: async (on: boolean) => { log.push(`ptt ${on ? 'on' : 'off'}`); } };
let played = 0;
const k = new ToneKeyer({ radio: () => radio, dataMode: () => 'DATA-U', pitch: () => 700,
  play: async (s, _r, onEnd) => { log.push(`play ${s.length}`); played++; setTimeout(onEnd, 30); return { stop: () => { log.push('stopped'); onEnd(); } }; } });
k.hangMs = 10; k.leadMs = 10;
await k.send('E', 20);
ok(log.join(' | ').replace(/play \d+/, 'play') === 'mode DATA-U | freq 7029300 | ptt on | play | ptt off | mode CW-R | freq 7030000', `sequence: ${log.join(' | ')}`);
ok(toneTxBusy(), 'power and presets hold off for a moment after a message');
log.length = 0;
const p = k.send('PARIS PARIS', 20);
await new Promise((r) => setTimeout(r, 40));
k.stop();
await p;
ok(log.includes('ptt off') && log[log.length - 1] === 'freq 7030000' && log.includes('mode CW-R'), `stopped: un-keyed and back on CW-R (${log.join(' | ')})`);
log.length = 0;
radio.state.mode = 'USB'; radio.state.freqHz = 14_060_000;
await k.send('E', 20);
ok(log.join(' | ').replace(/play \d+/, 'play') === 'ptt on | play | ptt off', 'already in USB (SSB screen): no mode or dial change');
const noData = { ...radio, caps: { modes: ['CW', 'USB'] }, state: { freqHz: 7_030_000, mode: 'CW' } };
log.length = 0;
const k2 = new ToneKeyer({ radio: () => noData, dataMode: () => 'DATA-U', pitch: () => 600, play: async (_s, _r, onEnd) => { setTimeout(onEnd, 5); return { stop() {} }; } });
k2.hangMs = 1; k2.leadMs = 1;
await k2.send('E', 20);
ok(log[0] === 'mode USB' && log[1] === 'freq 7029400', 'a radio without DATA-U uses USB');
ok(played >= 2, 'played');

console.log(fail ? `\n${fail} failed` : '\nAll CW tone tests passed');
process.exit(fail ? 1 : 0);
