// The CAT port's DTR/RTS when it opens, and which line a PTT or CW method uses.
import assert from 'node:assert/strict';
import { lineStates, methodLine } from '../src/settings';

let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };

t('most radios: both lines off', () => {
  for (const rig of ['ft710', 'g90', 'qmx', 'manual'] as const) assert.deepEqual(lineStates(rig, undefined), { dtr: false, rts: false });
});
t('(tr)uSDX: DTR on, RTS off (RTS keys it)', () => assert.deepEqual(lineStates('trusdx', { dtr: 'auto', rts: 'auto' }), { dtr: true, rts: false }));
t('held on or off by the setting', () => {
  assert.deepEqual(lineStates('ft710', { dtr: 'on', rts: 'on' }), { dtr: true, rts: true });
  assert.deepEqual(lineStates('trusdx', { dtr: 'off', rts: 'auto' }), { dtr: false, rts: false });
});
t('a line used for PTT or CW keying always starts off', () => {
  assert.deepEqual(lineStates('ft710', { dtr: 'on', rts: 'on' }, { method: 'cat-rts', key: '', label: '' }), { dtr: true, rts: false });
  assert.deepEqual(lineStates('trusdx', undefined, undefined, { method: 'cat-dtr', key: '', label: '' }), { dtr: false, rts: false });
  // A line on another port doesn't touch the CAT port's lines.
  assert.deepEqual(lineStates('ft710', { dtr: 'on', rts: 'off' }, { method: 'port-dtr', key: '', label: '' }), { dtr: true, rts: false });
});
t('method lines', () => {
  assert.equal(methodLine('cat'), null); assert.equal(methodLine('vox'), null);
  assert.equal(methodLine('cat-rts'), 'rts'); assert.equal(methodLine('port-dtr'), 'dtr'); assert.equal(methodLine('dtr'), 'dtr');
});
if (fails) process.exit(1);
