// Transmit privileges: the band in your IARU region, and with a US licence class the FCC segments for CW, data and
// phone (Part 97.301/97.305).
import assert from 'node:assert/strict';
import { privilegeProblem, txKindOf, txSpan } from '../src/privileges';
import { applyRegion, myBands } from '../src/region';

applyRegion(2);
const ok = (lic: Parameters<typeof privilegeProblem>[0], hz: number, mode: string, kind: Parameters<typeof privilegeProblem>[3], what: string) => assert.equal(privilegeProblem(lic, hz, mode, kind), null, what);
const no = (lic: Parameters<typeof privilegeProblem>[0], hz: number, mode: string, kind: Parameters<typeof privilegeProblem>[3], re: RegExp, what: string) => {
  const p = privilegeProblem(lic, hz, mode, kind); assert.ok(p && re.test(p), `${what}: ${p}`);
};
// Licence not set: band edges only.
ok(undefined, 14_074_000, 'DATA-U', 'data', 'FT8 20 m, no class');
ok(undefined, 14_020_000, 'CW', 'cw', 'CW 14.020, no class');
no(undefined, 7_350_000, 'USB', 'phone', /isn't in an amateur band/, '7.350 is out of band');
no(undefined, 14_349_000, 'USB', 'phone', /goes outside the 20 m band/, 'USB at 14.349 runs past 14.350');
// General.
ok('general', 14_074_000, 'DATA-U', 'data', 'General FT8 20 m');
ok('general', 7_074_000, 'DATA-U', 'data', 'General FT8 40 m');
ok('general', 3_573_000, 'DATA-U', 'data', 'General FT8 80 m');
ok('general', 14_250_000, 'USB', 'phone', 'General 20 m phone');
no('general', 14_020_000, 'CW', 'cw', /outside a US General's CW privileges on 20 m \(14\.025–14\.15/, 'General CW 14.020');
no('general', 14_175_000, 'USB', 'phone', /phone privileges on 20 m/, 'General phone 14.175');
no('general', 7_150_000, 'LSB', 'phone', /phone/, 'General phone 7.150');
no('general', 14_250_000, 'DATA-U', 'data', /data/, 'General data in the phone segment');
// Extra.
ok('extra', 14_020_000, 'CW', 'cw', 'Extra CW 14.020');
ok('extra', 14_160_000, 'USB', 'phone', 'Extra phone 14.160');
ok('extra', 7_150_000, 'LSB', 'phone', 'Extra 40 m LSB 7.150');
no('extra', 10_120_000, 'USB', 'phone', /no phone privileges on 30 m/, 'no phone on 30 m');
// Technician.
ok('tech', 28_400_000, 'USB', 'phone', 'Tech 10 m phone');
ok('tech', 28_074_000, 'DATA-U', 'data', 'Tech 10 m FT8');
ok('tech', 7_030_000, 'CW', 'cw', 'Tech 40 m CW');
no('tech', 7_074_000, 'DATA-U', 'data', /no data/, 'Tech has no FT8 on 40 m');
no('tech', 14_074_000, 'DATA-U', 'data', /no privileges on 20 m/, 'Tech has no 20 m');
no('tech', 28_600_000, 'USB', 'phone', /phone privileges on 10 m/, 'Tech phone stops at 28.500');
ok('tech', 146_520_000, 'FM', 'phone', 'Tech 2 m FM');
// Region 1: 40 m ends at 7.200, and there's no 1.25 m band.
applyRegion(1);
no(undefined, 7_250_000, 'LSB', 'phone', /outside the 40 m band in your IARU region/, '7.250 in Region 1');
no(undefined, 223_500_000, 'FM', 'phone', /isn't an amateur band in your IARU region/, '1.25 m in Region 1');
assert.ok(!myBands().some((b) => b.name === '1.25'), 'Region 1 band pickers leave out 1.25 m');
applyRegion(2);
assert.ok(myBands().some((b) => b.name === '1.25'), 'Region 2 band pickers keep 1.25 m');
// Helpers.
assert.deepEqual(txSpan(14_074_000, 'DATA-U'), [14_074_000, 14_076_800]);
assert.deepEqual(txSpan(7_200_000, 'LSB'), [7_197_200, 7_200_000]);
assert.equal(txKindOf('USB', true), 'data'); assert.equal(txKindOf('USB', false), 'phone'); assert.equal(txKindOf('CW-R', false), 'cw');
console.log('PASS  transmit privileges: region band edges and US Technician / General / Extra segments');
