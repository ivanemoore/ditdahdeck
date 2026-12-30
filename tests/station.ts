// Station details in each QSO: MY_RIG and MY_ANTENNA, from Settings → Radio or the activation's antenna.
import assert from 'node:assert/strict';
import { defaults, stationFor } from '../src/settings';
import { toAdifRecord } from '../src/log/qso';
import { adifToQso, parseAdif } from '../src/log/adif';
const s = { ...defaults(), rig: 'ft710' as const, myAntenna: 'EFHW at 30 ft' };
assert.deepEqual(stationFor(s), { myRig: 'Yaesu FT-710', myAntenna: 'EFHW at 30 ft' }, 'rig defaults to the radio model');
assert.deepEqual(stationFor({ ...s, myRig: 'FT-710 + amp' }).myRig, 'FT-710 + amp');
assert.equal(stationFor({ ...s, activationAntenna: 'Vertical' }).myAntenna, 'EFHW at 30 ft', 'the activation antenna only counts while activating');
assert.equal(stationFor({ ...s, activationAntenna: 'Vertical', activations: [{ sig: 'POTA', ref: 'US-4432' }] }).myAntenna, 'Vertical');
const rec = toAdifRecord({ id: 'x', timeOn: '2026-12-30T20:00:00Z', call: 'N0XYZ', freqHz: 14062000, mode: 'CW', rstSent: '599', rstRcvd: '599', myCall: 'K7STY', myRig: 'Yaesu FT-710', myAntenna: 'EFHW at 30 ft' });
assert.match(rec, /<MY_RIG:12>Yaesu FT-710/); assert.match(rec, /<MY_ANTENNA:13>EFHW at 30 ft/);
const back = adifToQso(parseAdif(rec)[0])!;
assert.equal(back.myRig, 'Yaesu FT-710'); assert.equal(back.myAntenna, 'EFHW at 30 ft');
console.log('PASS  station details: MY_RIG and MY_ANTENNA saved with each QSO, in and out of ADIF');
