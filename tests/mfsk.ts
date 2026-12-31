// MFSK16/32 and THOR (src/digi/mfsk.ts, thor.ts): our transmission decodes, in noise and off frequency; noise alone
// prints nothing; the varicode and Gray tables are fldigi's.
import assert from 'node:assert/strict';
import { encodeMfsk, grayDecode, grayEncode, MfskDecoder, MFSK_MODES, MFSK_VARICODE, variBits } from '../src/digi/mfsk';
import { encodeThor, ThorDecoder, THOR_MODES } from '../src/digi/thor';

assert.equal(variBits(13), '10101100', 'CR is 10101100 (fldigi mfskvaricode)');
assert.equal(variBits(0), '11101011100', 'NUL');
assert.equal(new Set(MFSK_VARICODE).size, 256, 'every code is different');
for (let i = 0; i < 16; i++) assert.equal(grayDecode(grayEncode(i)), i, 'Gray round trip');
let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const TEXT = 'CQ CQ DE K7STY K7STY QTH ARIZONA 73 K';
const run = (audio: Float32Array, dec: { process(x: Float32Array): void; onChar: ((c: string) => void) | null }, noise: number, rate: number) => {
  const x = new Float32Array(audio.length + rate * 2);
  for (let i = 0; i < x.length; i++) x[i] = (audio[i - rate] ?? 0) * 0.5 + noise * (rnd() - 0.5) * 1.7;
  let out = ''; dec.onChar = (c) => { out += c; };
  for (let i = 0; i < x.length; i += 4096) dec.process(x.subarray(i, i + 4096));
  return out;
};
const rate = 48000;
for (const n of ['MFSK16', 'MFSK32']) {
  const out = run(encodeMfsk(TEXT, MFSK_MODES[n], 1507, rate), new MfskDecoder(1500, rate, MFSK_MODES[n]), 1.5, rate);
  assert.ok(out.includes(TEXT), `${n} decodes in noise, 7 Hz off (${JSON.stringify(out)})`);
}
for (const n of ['THOR8', 'THOR11', 'THOR16', 'THOR22']) {
  const out = run(encodeThor(TEXT, THOR_MODES[n], 1520, rate), new ThorDecoder(1500, rate, THOR_MODES[n]), 1.5, rate);
  assert.ok(out.includes(TEXT), `${n} decodes in noise, 20 Hz off (${JSON.stringify(out)})`);
}
{ // noise alone: the squelch keeps it quiet
  const x = new Float32Array(rate * 30); for (let i = 0; i < x.length; i++) x[i] = rnd() - 0.5;
  for (const d of [new MfskDecoder(1500, rate, MFSK_MODES.MFSK32), new ThorDecoder(1500, rate, THOR_MODES.THOR22)]) {
    let out = ''; d.onChar = (c) => { out += c; };
    for (let i = 0; i < x.length; i += 4096) d.process(x.subarray(i, i + 4096));
    assert.ok(out.length <= 2, `noise prints (almost) nothing (${JSON.stringify(out)})`);
  }
}
console.log('PASS  MFSK16/32 and THOR8–22: decode in noise and off frequency; quiet on noise');
