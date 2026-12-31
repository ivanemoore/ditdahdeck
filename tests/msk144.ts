// MSK144 (src/digi/wsjt/msk144.ts): the port gives what WSJT-X gives. The two recordings are cut from WSJT-X's
// msk144sim output; the expected decodes are what WSJT-X's own decoder (mskrtd, built from its sources) printed for
// these same files: "1 1.6 1498 & W9XYZ K1ABC RR73", "2 2.5 1501 & W9XYZ K1ABC RR73" and "-1 2.0 1451 & K1ABC W9XYZ R-05".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc13, decodeMsk144, encode128_90, msk144Tones, msk144Wave } from '../src/digi/wsjt/msk144';

const wav = (f: string) => { const b = readFileSync(new URL(`./fixtures/${f}`, import.meta.url)); return new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length)); };
// Same message, SNR and frequency; the time to within 0.1 s (WSJT-X rounds it in single precision).
const same = (got: { snr: number; t: number; freq: number; msg: string }[], want: [number, number, number, string][], what: string) => {
  assert.equal(got.length, want.length, `${what}: ${got.length} decodes`);
  got.forEach((d, i) => { const [snr, t, f, msg] = want[i]; assert.ok(d.msg === msg && d.snr === snr && d.freq === f && Math.abs(d.t - t) <= 0.1, `${what}: ${JSON.stringify(d)} vs ${want[i]}`); });
};
same(decodeMsk144(wav('msk144-wsjtx-rr73.wav')), [[1, 1.6, 1498, 'W9XYZ K1ABC RR73'], [2, 2.5, 1501, 'W9XYZ K1ABC RR73']], 'the same decodes as WSJT-X (1)');
same(decodeMsk144(wav('msk144-wsjtx-r05.wav')), [[-1, 2.0, 1451, 'K1ABC W9XYZ R-05']], 'the same decodes as WSJT-X (2)');
// The tones msk144sim printed for "K1ABC W9XYZ EN37".
assert.equal(msk144Tones('K1ABC W9XYZ EN37')!.join(''), '110000110100111110010011011100001010010111110110100011101100001000110001' + '010011011010111110001010111011110111010010100000000101001000100110000101', 'tones match WSJT-X');
// Our own transmit audio, in noise, decodes.
const w = msk144Wave('CQ K7STY DM43', 3, 12000, 1500)!;
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const x = new Float32Array(w.length); for (let i = 0; i < w.length; i++) x[i] = 3000 * (w[i] * 0.6 + gauss());
assert.ok(decodeMsk144(x).some((d) => d.msg === 'CQ K7STY DM43'), 'our transmit audio decodes in noise');
const cw = encode128_90(new Array(77).fill(0).map((_, i) => i % 3 === 0 ? 1 : 0));
assert.equal(cw.length, 128);
assert.equal(crc13(new Array(77).fill(0)), 0);
console.log('PASS  MSK144: decodes as WSJT-X does, tones match, our audio decodes');
