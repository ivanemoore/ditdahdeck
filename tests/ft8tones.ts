// FT8 tones for radios that make the signal from the tone numbers (UV-K5 CEC): the tones, turned into audio here,
// decode back to the same message with the FT8 decoder DitDahDeck receives with.
import assert from 'node:assert/strict';
import { crc14, ft8Tones } from '../src/digi/wsjt/ft8tones';

const { decodeFT8 } = await import('@e04/ft8ts');
const audio = (tones: number[], base: number) => {
  const rate = 12000, nsps = 1920, out = new Float32Array(rate * 15);
  let ph = 0;
  tones.forEach((t, i) => {
    for (let n = 0; n < nsps; n++) { ph += (2 * Math.PI * (base + t * 6.25)) / rate; out[Math.round(0.5 * rate) + i * nsps + n] = 0.5 * Math.sin(ph); }
  });
  return out;
};
for (const msg of ['CQ K7STY DM43', 'CQ PDC K7STY DM43', 'W1AW K7STY -12', 'K7STY YO2RR 579 0013', 'YO2RR K7STY R 569 0001', 'W1AW K7STY RR73']) {
  const t = ft8Tones(msg);
  assert.ok(t && t.length === 79 && t.every((x) => x >= 0 && x <= 7), `${msg}: 79 tones 0–7`);
  assert.deepEqual(t!.slice(0, 7), [3, 1, 4, 0, 6, 5, 2], 'Costas sync at the start');
  assert.deepEqual(t!.slice(36, 43), [3, 1, 4, 0, 6, 5, 2]); assert.deepEqual(t!.slice(72), [3, 1, 4, 0, 6, 5, 2]);
  const got = decodeFT8(audio(t!, 1500)).map((d) => d.msg.trim());
  assert.ok(got.includes(msg), `${msg}: decodes back (${got.join(' | ')})`);
}
assert.equal(ft8Tones(''), null, 'nothing to send: null');
assert.equal(crc14(new Array(77).fill(0)), 0, 'CRC of all zeros');
console.log('PASS  FT8 tones: 79 tones with the Costas arrays, decoding back to the message');
