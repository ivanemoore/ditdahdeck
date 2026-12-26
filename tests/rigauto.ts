import { bestPreset, defaultRigAuto, opModeKey, powerFor, RECOMMENDED_POWER, seedPower, type BandModePreset } from '../src/rigauto';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
ok(opModeKey(false, 'FT8', 'USB') === 'SSB' && opModeKey(false, '', 'LSB') === 'SSB', 'phone on the main screen');
ok(opModeKey(false, 'FT8', 'CW-R') === 'CW' && opModeKey(false, '', 'DATA-U') === 'DATA' && opModeKey(false, '', 'RTTY') === 'RTTY', 'CW, data, RTTY');
ok(opModeKey(true, 'FT8', 'DATA-U') === 'FT8' && opModeKey(true, 'PSK63', 'DATA-U') === 'PSK' && opModeKey(true, 'WSPR', 'USB') === 'WSPR', 'Digital screen mode wins');
const a = { ...defaultRigAuto(), modePower: { g90: { SSB: 20, CW: 10, FT8: 15 }, ft710: { SSB: 100, RTTY: 40, WSPR: 5, CW: 400 } } };
const g90 = { minPowerW: 1, maxPowerW: 20 }, ft = { minPowerW: 5, maxPowerW: 100 };
ok(powerFor(a, 'g90', 'SSB', g90) === 20 && powerFor(a, 'g90', 'CW', g90) === 10 && powerFor(a, 'g90', 'FT8', g90) === 15, 'G90 powers');
ok(powerFor(a, 'ft710', 'SSB', ft) === 100 && powerFor(a, 'ft710', 'RTTY', ft) === 40 && powerFor(a, 'ft710', 'WSPR', ft) === 5, 'FT-710 powers');
ok(powerFor(a, 'ft710', 'CW', ft) === 100, 'clamped to the radio maximum');
ok(opModeKey(true, 'JS8', 'DATA-U') === 'DATA' && opModeKey(true, 'FLDIGI', 'DATA-U') === 'DATA', 'JS8 and fldigi use the Other data power');
ok(opModeKey(true, 'PSK63', 'DATA-U') === 'PSK' && opModeKey(true, 'FT8', 'DATA-U') === 'FT8' && opModeKey(false, 'JS8', 'CW') === 'CW', 'other modes keep their own');
ok(powerFor(a, 'ft710', 'FT8', ft) === null && powerFor(a, 'qmx', 'SSB', { minPowerW: 0, maxPowerW: 5 }) === null, 'unset: leave power alone');
{
  const b = defaultRigAuto();
  ok(seedPower(b, 'g90') && b.modePower.g90.SSB === 20 && b.modePower.g90.FT8 === 10 && b.modePower.g90.AM === 5, 'G90 starts with recommended powers');
  b.modePower.g90.SSB = 15;
  ok(!seedPower(b, 'g90') && b.modePower.g90.SSB === 15, 'your own powers are kept');
  b.modePower.ft710 = {};
  ok(!seedPower(b, 'ft710') && !Object.keys(b.modePower.ft710).length, 'emptied boxes stay empty');
  ok(seedPower(b, 'ft710', true) && b.modePower.ft710.SSB === 100, '"Use recommended" fills them in');
  ok(!seedPower(b, 'qmx') && !seedPower(b, 'trusdx') && !seedPower(b, 'manual') && b.modePower.qmx === undefined, 'nothing for radios whose power DitDahDeck can\'t set');
  ok(Object.values(RECOMMENDED_POWER).every((r) => r!.WSPR > 0 && r!.WSPR <= 5), 'WSPR at 5 W or less');
}
{
  const P: BandModePreset[] = [
    { id: 'a', rig: 'ft710', band: '20', mode: '', power: 60 },
    { id: 'b', rig: 'ft710', band: '', mode: 'CW', power: 30 },
    { id: 'c', rig: 'ft710', band: '20', mode: 'CW', power: 20 },
    { id: 'd', rig: 'g90', band: '20', mode: '', power: 15 },
    { id: 'e', rig: 'ft710', band: '40', mode: '', off: true },
  ];
  ok(bestPreset(P, 'ft710', '20', 'CW')?.id === 'c', 'band and mode beats band or mode alone');
  ok(bestPreset(P, 'ft710', '20', 'SSB')?.id === 'a' && bestPreset(P, 'ft710', '40', 'CW')?.id === 'b', 'band alone; mode alone');
  ok(bestPreset(P, 'g90', '20', 'CW')?.id === 'd' && bestPreset(P, 'ft710', '40', 'SSB') === null, 'per radio model; a preset turned off is skipped');
}
console.log(fail ? `${fail} FAILED` : 'All rig automation tests passed');
process.exit(fail ? 1 : 0);
