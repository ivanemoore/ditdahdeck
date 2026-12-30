// Their programs and references in the QSO form: one row per program, references comma-separated.
import assert from 'node:assert/strict';
import { actRows, actsToFields, fieldsToActs, rowsToFields, theirFromFields, theirToFields } from '../src/ui/qsoform';

assert.deepEqual(actRows('POTA', 'US-1234'), [{ sig: 'POTA', refs: 'US-1234' }], 'one program reads as before');
assert.deepEqual(actRows('', ''), [{ sig: '', refs: '' }]);
assert.deepEqual(actRows('POTA;SOTA', 'US-1234, US-5678;W7A/MN-001'), [{ sig: 'POTA', refs: 'US-1234, US-5678' }, { sig: 'SOTA', refs: 'W7A/MN-001' }]);
assert.deepEqual(rowsToFields([{ sig: 'POTA', refs: 'US-1' }, { sig: '', refs: '' }]), { sig: 'POTA', ref: 'US-1' }, 'empty extra rows are dropped');
assert.deepEqual(actsToFields([{ sig: 'POTA', ref: 'US-1234' }, { sig: 'WWFF', ref: 'KFF-1234' }, { sig: 'POTA', ref: 'US-5678' }]), { sig: 'POTA;WWFF', ref: 'US-1234, US-5678;KFF-1234' }, 'one row per program');
assert.deepEqual(fieldsToActs('POTA;WWFF', 'us-1234, US-5678;KFF-1234'), [{ sig: 'POTA', ref: 'US-1234' }, { sig: 'POTA', ref: 'US-5678' }, { sig: 'WWFF', ref: 'KFF-1234' }]);

// Saving: one program keeps theirSig/theirRef (no theirActs); several programs add theirActs.
assert.deepEqual(theirFromFields({ sig: 'POTA', ref: 'us-1234, US-5678' }), { theirSig: 'POTA', theirRef: 'US-1234,US-5678', theirActs: undefined });
assert.deepEqual(theirFromFields({ sig: '', ref: '' }), { theirSig: undefined, theirRef: undefined, theirActs: undefined });
const two = theirFromFields({ sig: 'POTA;WWFF', ref: 'US-1234;KFF-1234' });
assert.equal(two.theirSig, 'POTA'); assert.equal(two.theirRef, 'US-1234,KFF-1234');
assert.deepEqual(two.theirActs, [{ sig: 'POTA', ref: 'US-1234' }, { sig: 'WWFF', ref: 'KFF-1234' }]);
// A second row with nothing in it changes nothing.
assert.deepEqual(theirFromFields({ sig: 'POTA;SOTA', ref: 'US-1234;' }).theirActs, undefined);
// Round trip: logged QSO → form → logged QSO.
assert.deepEqual(theirToFields(two), { sig: 'POTA;WWFF', ref: 'US-1234;KFF-1234' });
assert.deepEqual(theirToFields({ theirSig: 'POTA', theirRef: 'US-1234,US-5678' }), { sig: 'POTA', ref: 'US-1234, US-5678' });
assert.deepEqual(theirFromFields(theirToFields(two)), two);
console.log('PASS  their programs: one row per program, references comma-separated, saved and read back');
