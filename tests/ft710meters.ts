// FT-710 meter readings to watts and SWR. Power: measured on a real FT-710 into a dummy load with a Surecom wattmeter
// (Dec 2026); Hamlib's points read 16 W at 10 W and 91 W at 108 W.
import assert from 'node:assert/strict';
import { poWattsFromRaw, swrFromRaw } from '../src/radio/ft710';
import { YAESU_MODELS } from '../src/radio/yaesu-models';
let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
t('the measured points', () => {
  assert.equal(poWattsFromRaw(0), 0);
  near(poWattsFromRaw(64), 10.1, 0.05); near(poWattsFromRaw(97), 25.4, 0.05);
  near(poWattsFromRaw(137), 53.4, 0.05); near(poWattsFromRaw(193), 107.7, 0.05);
});
t('in between and above', () => {
  const w = poWattsFromRaw(117); assert.ok(w > 37 && w < 42, `${w}`);     // ~40 W
  const top = poWattsFromRaw(205); assert.ok(top > 110 && top < 125, `${top}`);
  assert.ok(poWattsFromRaw(255) <= 130);
});
t('the model table matches', () => assert.deepEqual(YAESU_MODELS.ft710.po.at(-1), [193, 107.7]));
t('SWR', () => {
  assert.equal(swrFromRaw(0), 1); assert.equal(swrFromRaw(52), 1.5); assert.equal(swrFromRaw(89), 2);
  assert.ok(swrFromRaw(255) >= 9.9);
});
if (fails) process.exit(1);
console.log('All FT-710 meter tests passed');
