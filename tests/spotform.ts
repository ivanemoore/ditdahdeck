// The spot window's Band picker (Jan 2027): your last frequency there in that mode, else the usual one.
import assert from 'node:assert/strict';
import { freqForBand, SPOT_BANDS, SPOT_MODES, bandLabel } from '../src/spotform';

const log = [
  { freqHz: 14_285_000, mode: 'SSB', timeOn: '2027-01-01T17:00:00Z' },
  { freqHz: 14_310_000, mode: 'SSB', timeOn: '2027-01-01T18:00:00Z' },
  { freqHz: 14_062_000, mode: 'CW', timeOn: '2027-01-01T19:00:00Z' },
  { freqHz: 7_185_000, mode: 'LSB', timeOn: '2026-12-01T19:00:00Z' },
];
assert.equal(freqForBand('20', 'SSB', log), 14_310_000, 'the most recent SSB QSO on 20 m');
assert.equal(freqForBand('20', 'CW', log), 14_062_000);
assert.equal(freqForBand('40', 'SSB', log), 7_185_000, 'LSB counts as SSB');
assert.equal(freqForBand('20', 'FT8', log), 14_074_000, 'nothing logged: the FT8 frequency');
assert.equal(freqForBand('40', 'FT4', []), 7_047_500);
assert.equal(freqForBand('40', 'CW', []), 7_030_000, 'the CW segment start');
assert.equal(freqForBand('17', 'SSB', []), 18_140_000, 'the band start');
assert.equal(freqForBand('20', 'JS8', []), 14_078_000, 'other digital modes: their usual dial');
assert.equal(freqForBand('99', 'SSB', []), null);
assert.ok(SPOT_BANDS.includes('20') && SPOT_BANDS.includes('70c') && SPOT_MODES.includes('FT8'));
assert.equal(bandLabel('70c'), '70 cm'); assert.equal(bandLabel('20'), '20 m');
console.log('PASS  Spot window band picker: your last frequency on the band in that mode, else the usual one');
