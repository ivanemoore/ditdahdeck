// Which digital modes the active radio can use.
import assert from 'node:assert/strict';
import { digiModeNotes } from '../src/radio/abilities';
const qmx = digiModeNotes({ rig: 'qmx', platform: 'electron', maxW: 5 });
assert.ok(qmx.PSK31?.off && qmx.HELL?.off, 'QMX: no PSK or Hell');
assert.ok(!qmx.FT8?.off && !qmx.RTTY?.off && !qmx.WSPR?.off && !qmx.OLIVIA?.off, 'QMX: FSK modes fine');
const man = digiModeNotes({ rig: 'manual', manualModes: ['FM'], platform: 'electron' });
assert.ok(man.FT8?.off, 'an FM-only radio without CAT: none');
assert.ok(!digiModeNotes({ rig: 'manual', manualModes: ['FM', 'USB'], platform: 'electron' }).FT8?.off);
assert.ok(digiModeNotes({ rig: 'ft710', platform: 'android', maxW: 100 }).FLDIGI?.off, 'fldigi: not on the phone');
assert.match(digiModeNotes({ rig: 'ft710', platform: 'electron', maxW: 100 }).WSPR?.warn ?? '', /Long transmissions/);
assert.match(digiModeNotes({ rig: 'g90', platform: 'electron', maxW: 20 }).FT8?.warn ?? '', /audio interface/);
assert.deepEqual(digiModeNotes({ rig: 'ft710', platform: 'electron', maxW: 10 }), {}, 'FT-710 at QRP: everything');
console.log('PASS  digital modes the radio can use (QMX single tone, no-CAT radios, fldigi, long transmissions)');
