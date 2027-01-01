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
{
  const { privilegeProblem, privilegeRanges, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  // Germany (AFuV Anlage 1, 2024) and South Africa (ICASA Annexure I), both IARU Region 1.
  applyRegion(1);
  assert.equal(privilegeProblem('DE-N', 28_400_000, 'USB', 'phone'), null, 'Klasse N: 10 m');
  assert.match(privilegeProblem('DE-N', 7_074_000, 'USB', 'data') ?? '', /Klasse N/, 'Klasse N: no 40 m');
  assert.equal(privilegeProblem('DE-E', 3_573_000, 'USB', 'data'), null, 'Klasse E: 80 m');
  assert.equal(privilegeProblem('DE-E', 21_074_000, 'USB', 'data'), null, 'Klasse E: 15 m');
  assert.ok(privilegeProblem('DE-E', 14_074_000, 'USB', 'data'), 'Klasse E: no 20 m');
  assert.ok(privilegeProblem('DE-E', 7_074_000, 'USB', 'data'), 'Klasse E: no 40 m');
  assert.equal(privilegeProblem('DE-A', 14_074_000, 'USB', 'data'), null, 'Klasse A: 20 m');
  assert.equal(privilegeProblem('DE-A', 5_357_000, 'USB', 'data'), null, 'Klasse A: 60 m channel');
  assert.ok(privilegeProblem('DE-A', 52_500_000, 'FM', 'phone'), 'Klasse A: 6 m stops at 52 MHz');
  assert.deepEqual(privilegeRanges('DE-E', '160', 'cw').ok, [[1_810_000, 2_000_000]]);
  assert.equal(licenceMaxW('DE-N'), 10); assert.equal(licenceMaxW('DE-E'), 100); assert.equal(licenceMaxW('DE-A'), 750);
  assert.equal(privilegeProblem('ZA-B', 7_074_000, 'USB', 'data'), null, 'Class B: 40 m');
  assert.equal(privilegeProblem('ZA-B', 28_400_000, 'USB', 'phone'), null, 'Class B: 28.3–28.5');
  assert.equal(privilegeProblem('ZA-B', 28_074_000, 'USB', 'data'), null, 'Class B: FT8 on 28.074 (inside 28.05–28.15)');
  assert.match(privilegeProblem('ZA-B', 28_200_000, 'USB', 'phone') ?? '', /28\.05–28\.15, 28\.30?–28\.50?/, 'Class B: not 28.2');
  assert.ok(privilegeProblem('ZA-B', 14_074_000, 'USB', 'data'), 'Class B: no 20 m');
  assert.equal(privilegeProblem('ZA-A', 14_074_000, 'USB', 'data'), null, 'Class A: 20 m');
  assert.equal(licenceMaxW('ZA-A'), 1000);
  applyRegion(2);
  console.log('PASS  Germany (Klasse N, E, A) and South Africa (Class B, A) licences');
}
{
  const { privilegeProblem, privilegeRanges, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  // India (WPC), IARU Region 3: Restricted is phone only on HF and has no Morse.
  applyRegion(3);
  assert.equal(privilegeProblem('IN-restricted', 7_150_000, 'LSB', 'phone'), null, 'Restricted: 40 m phone');
  assert.match(privilegeProblem('IN-restricted', 7_074_000, 'USB', 'data') ?? '', /only use phone/, 'Restricted: no FT8 on HF');
  assert.match(privilegeProblem('IN-restricted', 7_010_000, 'CW', 'cw') ?? '', /Morse/, 'Restricted: no CW');
  assert.equal(privilegeProblem('IN-restricted', 144_174_000, 'USB', 'data'), null, 'Restricted: data on 2 m');
  assert.ok(privilegeProblem('IN-restricted', 10_136_000, 'USB', 'phone'), 'Restricted: no 30 m');
  assert.deepEqual(privilegeRanges('IN-restricted', '40', 'data').ok, [], 'band map: no data on 40 m for Restricted');
  assert.equal(privilegeProblem('IN-general', 10_136_000, 'USB', 'data'), null, 'General: 30 m');
  assert.ok(privilegeProblem('IN-general', 3_800_000, 'LSB', 'phone'), 'General: 3.7–3.89 isn\'t amateur in India');
  assert.equal(privilegeProblem('IN-general', 3_895_000, 'LSB', 'phone'), null, 'General: 3.89–3.9');
  assert.equal(licenceMaxW('IN-restricted'), 50); assert.equal(licenceMaxW('IN-general'), 400);
  assert.ok(['Germany', 'South Africa', 'India'].every((n) => LICENCE_CHOICES.some((c) => c.country === n)));
  applyRegion(2);
  console.log('PASS  India (Restricted, General) licences');
}
{
  const { privilegeProblem, privilegeRanges, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  // Brazil (Anatel Ato 926/2024 Table I), IARU Region 2.
  applyRegion(2);
  assert.equal(privilegeProblem('BR-C', 7_030_000, 'CW', 'cw'), null, 'Classe C: 40 m below 7.047');
  assert.match(privilegeProblem('BR-C', 7_074_000, 'USB', 'data') ?? '', /Classe C/, 'Classe C: 7.074 is Classe B and up');
  assert.equal(privilegeProblem('BR-B', 7_074_000, 'USB', 'data'), null, 'Classe B: all of 40 m');
  assert.ok(privilegeProblem('BR-B', 14_074_000, 'USB', 'data'), 'Classe B: no 20 m');
  assert.equal(privilegeProblem('BR-A', 14_074_000, 'USB', 'data'), null, 'Classe A: 20 m');
  assert.equal(privilegeProblem('BR-C', 146_520_000, 'FM', 'phone'), null, 'Classe C: 2 m');
  assert.equal(privilegeProblem('BR-C', 432_100_000, 'USB', 'phone'), null, 'Classe C: 70 cm');
  assert.deepEqual(privilegeRanges('BR-C', '15', 'data').ok, [[21_000_000, 21_150_000]]);
  assert.equal(licenceMaxW('BR-C'), 100); assert.equal(licenceMaxW('BR-B'), 1000); assert.equal(licenceMaxW('BR-A'), 1500);
  // France (ARCEP 2019-1412), Italy and Spain: Region 1.
  applyRegion(1);
  assert.equal(privilegeProblem('FR', 7_074_000, 'USB', 'data'), null, 'France: 40 m');
  assert.ok(privilegeProblem('FR', 1_900_000, 'LSB', 'phone'), 'France: 160 m stops at 1.85 MHz');
  assert.equal(privilegeProblem('FR', 5_357_000, 'USB', 'data'), null, 'France: 60 m channel');
  assert.ok(privilegeProblem('FR-3', 14_074_000, 'USB', 'data'), 'France class 3: no HF');
  assert.equal(privilegeProblem('FR-3', 144_300_000, 'USB', 'phone'), null, 'France class 3: 2 m');
  assert.ok(privilegeProblem('IT-A', 1_820_000, 'CW', 'cw'), 'Italy: 160 m starts at 1.83 MHz');
  assert.equal(privilegeProblem('IT-A', 1_840_000, 'USB', 'data'), null, 'Italy: 1.840 FT8');
  assert.equal(privilegeProblem('ES', 14_074_000, 'USB', 'data'), null, 'Spain: 20 m');
  assert.ok(privilegeProblem('ES', 52_500_000, 'FM', 'phone'), 'Spain: 6 m stops at 52 MHz');
  assert.equal(licenceMaxW('FR'), 500); assert.equal(licenceMaxW('FR-3'), 10); assert.equal(licenceMaxW('IT-A'), 500); assert.equal(licenceMaxW('ES'), 1000);
  assert.ok(['Brazil', 'France', 'Italy', 'Spain'].every((n) => LICENCE_CHOICES.some((c) => c.country === n)));
  applyRegion(2);
  console.log('PASS  Brazil (Classe C, B, A), France (class 3, full), Italy and Spain licences');
}
{
  const { privilegeProblem, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  // Netherlands (RDI) and Poland (UKE 2026), Region 1.
  applyRegion(1);
  assert.equal(privilegeProblem('NL-N', 14_300_000, 'USB', 'phone'), null, 'N: all of 20 m since 2024');
  assert.equal(privilegeProblem('NL-N', 7_074_000, 'USB', 'data'), null, 'N: 40 m');
  assert.ok(privilegeProblem('NL-N', 3_573_000, 'USB', 'data'), 'N: no 80 m');
  assert.ok(privilegeProblem('NL-N', 21_074_000, 'USB', 'data'), 'N: no 15 m');
  assert.equal(privilegeProblem('NL-F', 3_573_000, 'USB', 'data'), null, 'F: 80 m');
  assert.equal(privilegeProblem('PL-3', 10_136_000, 'USB', 'data'), null, 'category 3: 30 m');
  assert.ok(privilegeProblem('PL-3', 50_313_000, 'USB', 'data'), 'category 3: no 6 m');
  assert.ok(privilegeProblem('PL-3', 5_357_000, 'USB', 'data'), 'category 3: no 60 m');
  assert.equal(privilegeProblem('PL-1', 50_313_000, 'USB', 'data'), null, 'category 1: 6 m');
  assert.equal(licenceMaxW('NL-N'), 100); assert.equal(licenceMaxW('NL-F'), 400); assert.equal(licenceMaxW('PL-3'), 100); assert.equal(licenceMaxW('PL-1'), 500); assert.equal(licenceMaxW('PL-1x'), 1500);
  assert.ok(['Netherlands', 'Poland'].every((n) => LICENCE_CHOICES.some((c) => c.country === n)));
  applyRegion(2);
  console.log('PASS  Netherlands (N, F) and Poland (category 3, 1) licences');
}
{
  const { privilegeProblem, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  // Belgium, Austria, Switzerland and Sweden (Region 1).
  applyRegion(1);
  assert.equal(privilegeProblem('BE-C', 10_136_000, 'USB', 'data'), null, 'ON3: 30 m');
  assert.ok(privilegeProblem('BE-C', 1_840_000, 'USB', 'data'), 'ON3: no 160 m');
  assert.ok(privilegeProblem('BE-C', 50_313_000, 'USB', 'data'), 'ON3: no 6 m');
  assert.equal(privilegeProblem('BE-B', 50_313_000, 'USB', 'data'), null, 'ON2: 6 m');
  assert.ok(privilegeProblem('BE-B', 5_357_000, 'USB', 'data'), 'ON2: no 60 m');
  assert.equal(privilegeProblem('BE-A', 5_357_000, 'USB', 'data'), null, 'class A: 60 m');
  assert.ok(privilegeProblem('AT-3', 14_074_000, 'USB', 'data'), 'Austria class 3: no HF');
  assert.equal(privilegeProblem('AT-3', 145_500_000, 'FM', 'phone'), null, 'Austria class 3: 2 m');
  assert.equal(privilegeProblem('CH-HB3', 21_074_000, 'USB', 'data'), null, 'HB3: 15 m');
  assert.ok(privilegeProblem('CH-HB3', 14_074_000, 'USB', 'data'), 'HB3: no 20 m');
  assert.equal(privilegeProblem('SE-entry', 50_313_000, 'USB', 'data'), null, 'Sweden entry: 6 m');
  assert.ok(privilegeProblem('SE-entry', 3_573_000, 'USB', 'data'), 'Sweden entry: no 80 m');
  assert.ok(privilegeProblem('SE', 430_500_000, 'FM', 'phone'), 'Sweden: 70 cm starts at 432 MHz');
  assert.equal(privilegeProblem('SE', 432_100_000, 'USB', 'phone'), null, 'Sweden: 432.1');
  assert.deepEqual(['BE-C', 'BE-B', 'BE-A', 'AT-3', 'AT-1', 'CH-HB3', 'CH-HB9', 'SE-entry', 'SE'].map((l) => licenceMaxW(l as never)), [25, 100, 1500, 100, 1000, 100, 1000, 25, 200]);
  assert.ok(['Belgium', 'Austria', 'Switzerland', 'Sweden'].every((n) => LICENCE_CHOICES.some((c) => c.country === n)));
  applyRegion(2);
  console.log('PASS  Belgium (ON3, ON2, A), Austria (3, 1), Switzerland (HB3, HB9) and Sweden (entry, full) licences');
}
{
  const { privilegeProblem, licenceMaxW, LICENCE_CHOICES } = await import('../src/privileges');
  applyRegion(1);
  // Denmark (BEK 1423/2025) and Finland (Traficom 2025).
  assert.ok(privilegeProblem('DK-D', 14_074_000, 'USB', 'data'), 'Denmark D: no HF');
  assert.equal(privilegeProblem('DK-D', 50_313_000, 'USB', 'data'), null, 'Denmark D: 6 m');
  assert.equal(privilegeProblem('DK-B', 5_357_000, 'USB', 'data'), null, 'Denmark B: 60 m');
  assert.ok(privilegeProblem('DK-A', 431_000_000, 'FM', 'phone'), 'Denmark: 70 cm from 432 MHz');
  assert.equal(privilegeProblem('FI-basic', 14_074_000, 'USB', 'data'), null, 'Finland basic: 20 m');
  assert.equal(privilegeProblem('FI-general', 50_313_000, 'USB', 'data'), null, 'Finland: 6 m');
  assert.deepEqual(['DK-D', 'DK-B', 'DK-A', 'FI-basic', 'FI-general'].map((l) => licenceMaxW(l as never)), [50, 100, 1000, 120, 1500]);
  assert.ok(['Denmark', 'Finland'].every((n) => LICENCE_CHOICES.some((c) => c.country === n)));
  applyRegion(2);
  console.log('PASS  Denmark (D, B, A) and Finland (basic, general) licences');
}
