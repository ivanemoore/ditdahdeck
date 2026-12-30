// Spots outside your privileges: which ones you couldn't answer.
import assert from 'node:assert/strict';
import { spotPrivilegeProblem as why } from '../src/privileges';
import { applyRegion } from '../src/region';
applyRegion(2);
assert.match(why('general', { freqHz: 14_020_000, mode: 'CW' }) ?? '', /General/, 'a General can\'t answer CW on 14.020');
assert.equal(why('extra', { freqHz: 14_020_000, mode: 'CW' }), null);
assert.match(why('tech', { freqHz: 14_074_000, mode: 'FT8' }) ?? '', /Technician has no/, 'a Technician on 20 m FT8');
assert.equal(why('general', { freqHz: 14_074_000, mode: 'FT8' }), null);
assert.match(why('general', { freqHz: 7_150_000, mode: 'SSB' }) ?? '', /phone/, '40 m SSB below 7.175 for a General (LSB)');
assert.equal(why('general', { freqHz: 7_200_000, mode: 'SSB' }), null);
assert.equal(why('general', { freqHz: 14_074_000, mode: '' }), null, 'unknown mode: not judged');
assert.equal(why('', { freqHz: 14_020_000, mode: 'CW' }), null, 'no licence: only band edges');
console.log('PASS  spots outside your privileges are found (licence class and mode)');
import { privilegeRanges } from '../src/privileges';
{
  const r = privilegeRanges('general', '20', 'phone');
  assert.deepEqual(r.ok, [[14_225_000, 14_350_000]], 'General phone on 20 m');
  assert.deepEqual(r.edges, [14_000_000, 14_350_000]);
  assert.deepEqual(privilegeRanges('extra', '40', 'cw').ok, [[7_000_000, 7_300_000]], 'neighbouring CW segments read as one');
  assert.deepEqual(privilegeRanges('', '40', 'phone').ok, [[7_000_000, 7_300_000]], 'no class: the band in your region');
  assert.deepEqual(privilegeRanges('tech', '20', 'data').ok, [], 'Technician: nothing on 20 m');
  console.log('PASS  band map privilege ranges per class and mode');
}
