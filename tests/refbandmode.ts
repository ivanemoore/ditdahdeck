// New references by band and mode: worked before, but not on this band in this mode group.
import assert from 'node:assert/strict';
import { modeGroup, newOnBandMode, workedRefs, workedRefsBandMode, bandModeLabel } from '../src/refs/newref';
import { bandOf } from '../src/bands';
const log = [{ theirSig: 'POTA', theirRef: 'US-4432', freqHz: 14_285_000, mode: 'SSB' }, { theirSig: 'POTA', theirRef: 'US-0001', freqHz: 7_032_000, mode: 'CW' }];
const c = { worked: workedRefs(log), workedBM: workedRefsBandMode(log, (hz) => bandOf(hz)?.name ?? null), haveLog: true };
assert.equal(modeGroup('FT8'), 'DG'); assert.equal(modeGroup('USB'), 'PH');
assert.deepEqual(newOnBandMode([{ id: 'US-4432' }], 'POTA', '20', 'CW', c), [{ id: 'US-4432', sig: 'POTA' }], '20 m CW is new for a park worked on 20 m SSB');
assert.deepEqual(newOnBandMode([{ id: 'US-4432' }], 'POTA', '20', 'USB', c), [], 'same band, same mode group');
assert.deepEqual(newOnBandMode([{ id: 'US-9999' }], 'POTA', '20', 'CW', c), [], 'a park never worked is NEW PARK, not this');
assert.deepEqual(newOnBandMode([{ id: 'US-0001' }], 'POTA', '40', 'FT8', c), [{ id: 'US-0001', sig: 'POTA' }]);
assert.equal(bandModeLabel('20', 'CW'), 'NEW 20m CW');
console.log('PASS  references new on a band and mode');
