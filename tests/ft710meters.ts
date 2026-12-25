// FT-710 meter readings to watts and SWR (Hamlib's FT-710 calibration). The PO meter isn't linear: a reading near half
// scale is about 38 W, not 48 W (checked against a Surecom meter: 37.6 W at 40 W set).
import assert from 'node:assert/strict';
import { poWattsFromRaw, swrFromRaw } from '../src/radio/ft710';
let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
t('calibration points', () => {
  assert.equal(poWattsFromRaw(0), 0); assert.equal(poWattsFromRaw(27), 5); assert.equal(poWattsFromRaw(94), 25);
  assert.equal(poWattsFromRaw(147), 50); assert.equal(poWattsFromRaw(205), 100);
});
t('half scale is about 38 W (was shown as 48 W)', () => { const w = poWattsFromRaw(122); assert.ok(w > 36 && w < 40, `${w}`); });
t('SWR', () => {
  assert.equal(swrFromRaw(0), 1); assert.equal(swrFromRaw(52), 1.5); assert.equal(swrFromRaw(89), 2);
  assert.ok(swrFromRaw(255) >= 9.9);
});
if (fails) process.exit(1);
