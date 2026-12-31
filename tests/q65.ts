// Q65 (src/digi/wsjt/q65.ts + WSJT-X's codec as WebAssembly). The tones are the ones WSJT-X's q65sim printed for
// the same message; our own transmission, in noise, decodes (several at once, and with AP on MyCall). During
// development the decoder gave the same decodes, SNRs, DTs and frequencies as WSJT-X's own (built from its sources)
// on 50 q65sim files (30A, 60A–D, -18 to -28 dB, with and without Doppler spread), on four signals in one file, and on
// AP (MyCall) decodes.
import assert from 'node:assert/strict';
import { decodeQ65, parseQ65, q65StartS, q65Tones, q65Wave } from '../src/digi/wsjt/q65';

const WSJTX = '0 3 28 56 36 21 7 6 0 10 56 0 0 1 0 34 23 19 43 64 29 0 0 9 24 0 0 18 18 9 39 38 0 23 0 32 18 0 24 46 46 60 32 10 41 0 64 58 57 0 58 44 22 8 0 55 46 60 13 0 13 0 4 7 4 0 41 9 0 11 47 25 25 0 27 0 7 45 19 5 52 8 51 20 0';
assert.equal((await q65Tones('K1ABC W9XYZ EN37'))!.join(' '), WSJTX, 'tones match WSJT-X (q65sim)');
assert.deepEqual(parseQ65('30A'), { period: 30, sub: 0 }); assert.deepEqual(parseQ65('60c'), { period: 60, sub: 2 }); assert.equal(parseQ65('45A'), null);
assert.equal(q65StartS(30), 0.5); assert.equal(q65StartS(60), 1.0);

let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
/** A period of audio (16-bit scale) with these messages at these frequencies, SNR in 2500 Hz. */
async function period(sigs: { msg: string; hz: number }[], p: 30 | 60, sub: number, snrDb: number) {
  const n = p * 12000, x = new Float32Array(n);
  const start = Math.round(q65StartS(p) * 12000), sig = Math.sqrt(2 * 10 ** (snrDb / 10) * 2500 / 6000); // noise power 1 in 6 kHz
  for (const s of sigs) { const w = (await q65Wave(s.msg, p, sub, 12000, s.hz))!; for (let i = 0; i < w.length && start + i < n; i++) x[start + i] += sig * w[i]; }
  for (let i = 0; i < n; i++) x[i] = 1000 * (x[i] + gauss());
  return x;
}
{
  const r = await decodeQ65(await period([{ msg: 'CQ K7STY DM43', hz: 1500 }], 30, 0, -18), { period: 30, sub: 0, rxHz: 1500, tol: 100, depth: 2 });
  assert.ok(r.some((d) => d.msg === 'CQ K7STY DM43' && Math.abs(d.freq - 1500) <= 3 && Math.abs(d.snr + 18) <= 3), `Q65-30A at -18 dB decodes (${JSON.stringify(r)})`);
}
{
  const r = await decodeQ65(await period([{ msg: 'K7STY N0XYZ EM12', hz: 900 }, { msg: 'CQ W9XYZ EN37', hz: 1700 }], 60, 1, -20), { period: 60, sub: 1, rxHz: 1500, tol: 100, depth: 2, mycall: 'K7STY' });
  assert.deepEqual(r.map((d) => d.msg).sort(), ['CQ W9XYZ EN37', 'K7STY N0XYZ EM12'], `Q65-60B: two signals in the band (${JSON.stringify(r)})`);
}
console.log('PASS  Q65: tones match WSJT-X, our audio decodes (several signals, 30A and 60B)');
