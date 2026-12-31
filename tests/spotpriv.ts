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
import { privilegeProblem, setPrivilegeLocation, spotAnswerable, licenceName } from '../src/privileges';
{
  // US: 7.085 phone is outside an Extra's privileges in the lower 48, inside in Hawaii (south of 20° N) or Alaska west of 130° W.
  setPrivilegeLocation(33.4, -111.9);
  assert.match(privilegeProblem('extra', 7_085_000, 'LSB', 'phone') ?? '', /phone/);
  setPrivilegeLocation(19.7, -155.1);
  assert.equal(privilegeProblem('extra', 7_085_000, 'LSB', 'phone'), null, 'Hawaii: 7.075–7.100 phone');
  assert.equal(privilegeProblem('general', 7_085_000, 'LSB', 'phone'), null);
  assert.match(privilegeProblem('tech', 7_085_000, 'LSB', 'phone') ?? '', /Technician/);
  setPrivilegeLocation(33.4, -111.9);
  // Canada, NZ: bands, not modes.
  assert.match(privilegeProblem('CA-basic', 7_085_000, 'LSB', 'phone') ?? '', /30 MHz/);
  assert.equal(privilegeProblem('CA-honours', 7_085_000, 'LSB', 'phone'), null);
  assert.equal(privilegeProblem('CA-basic', 146_520_000, 'FM', 'phone'), null);
  assert.match(privilegeProblem('NZ-new', 14_200_000, 'USB', 'phone') ?? '', /3 months/);
  assert.equal(privilegeProblem('NZ-new', 3_600_000, 'LSB', 'phone'), null);
  assert.equal(licenceName('GB-full'), 'UK Full');
  // A ZL on 7.085 phone listening up: a US Extra works them split.
  assert.deepEqual(spotAnswerable('extra', { freqHz: 7_085_000, mode: 'SSB', comment: 'UP 5' }), { why: null, split: true });
  assert.equal(spotAnswerable('extra', { freqHz: 7_085_000, mode: 'SSB', comment: 'CQ' }).split, false);
  console.log('PASS  other licences (Canada, UK, NZ), the US Pacific 40 m phone allowance, split spots');
}

// Australia (ACMA class licence tables A–C) and Japan (operator classes), in Region 3.
{
  const { applyRegion } = await import('../src/region');
  const { privilegeProblem, privilegeRanges, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  applyRegion(3);
  assert.equal(privilegeProblem('AU-foundation', 7_150_000, 'LSB', 'phone'), null, 'Foundation 40 m');
  assert.match(privilegeProblem('AU-foundation', 14_200_000, 'USB', 'phone') ?? '', /Foundation/, 'Foundation has no 20 m');
  assert.match(privilegeProblem('AU-foundation', 3_750_000, 'LSB', 'phone') ?? '', /3\.5.*3\.7/, 'Foundation 80 m stops at 3.7');
  assert.equal(privilegeProblem('AU-standard', 14_200_000, 'USB', 'phone'), null, 'Standard has 20 m');
  assert.ok(privilegeProblem('AU-standard', 10_136_000, 'USB', 'data'), 'Standard has no 30 m');
  assert.equal(privilegeProblem('AU-advanced', 10_136_000, 'USB', 'data'), null, 'Advanced 30 m');
  assert.ok(privilegeProblem('AU-advanced', 3_750_000, 'LSB', 'phone'), 'Advanced: 3.7–3.776 is not amateur in Australia');
  assert.equal(privilegeProblem('AU-advanced', 3_790_000, 'LSB', 'phone'), null, 'Advanced: 3.776–3.8');
  assert.deepEqual(privilegeRanges('AU-foundation', '80', 'phone').ok, [[3_500_000, 3_700_000]]);
  assert.equal(licenceMaxW('AU-foundation'), 10); assert.equal(licenceMaxW('AU-advanced'), 400);
  assert.ok(privilegeProblem('JP-3', 14_074_000, 'USB', 'data'), 'Japan 3rd class: no 20 m');
  assert.equal(privilegeProblem('JP-3', 18_100_000, 'USB', 'data'), null, 'Japan 3rd class: 17 m');
  assert.ok(privilegeProblem('JP-4', 18_100_000, 'USB', 'data'), 'Japan 4th class: no 17 m');
  assert.match(privilegeProblem('JP-4', 7_010_000, 'CW', 'cw') ?? '', /Morse/, 'Japan 4th class: no CW');
  assert.equal(privilegeProblem('JP-4', 7_050_000, 'LSB', 'phone'), null);
  assert.equal(licenceMaxW('JP-2'), 200);
  assert.ok(LICENCE_CHOICES.some((c) => c.country === 'Australia') && LICENCE_CHOICES.some((c) => c.country === 'Japan'));
  applyRegion(2);
  console.log('PASS  Australia (Foundation, Standard, Advanced) and Japan (1st to 4th class) licences');
}
