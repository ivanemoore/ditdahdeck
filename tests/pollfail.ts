// One rejected poll ("Radio rejected TX;" when the FT-710 is busy with a new frequency or power) is a note, not an
// error; three in a row is an error, and a radio that stays silent isn't an error twice a second
// (the rest are notes in the CAT log, where repeats are counted).
import assert from 'node:assert/strict';
import { pollFailLevel } from '../src/radio/ft710';

assert.equal(pollFailLevel(1), 'info');
assert.equal(pollFailLevel(2), 'info');
assert.equal(pollFailLevel(3), 'err');
assert.equal(pollFailLevel(4), 'info');
assert.equal(pollFailLevel(119), 'info');
assert.equal(pollFailLevel(120), 'err');
console.log('PASS  a single rejected poll is a note; three in a row is an error, not repeated');
