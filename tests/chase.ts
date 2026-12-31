// The to-chase list.
import assert from 'node:assert/strict';
import { chasedOn, isChased, pruneWorked, toggleChase } from '../src/chase';
import { alertReason, defaultAlerts } from '../src/alerts';
let l = toggleChase([], { sig: 'POTA', ref: 'us-1234', name: 'Somewhere SP' });
l = toggleChase(l, { sig: 'SOTA', ref: 'W7A/MN-001' });
assert.ok(isChased(l, 'POTA', 'US-1234'));
assert.equal(toggleChase(l, { sig: 'SOTA', ref: 'W7A/MN-001' }).length, 1, 'a second click takes it off');
const sp = { id: 's', call: 'N0XYZ', freqHz: 14_062_000, mode: 'CW', sig: 'POTA', sigs: ['POTA'], refs: [{ id: 'US-1234' }], time: Date.now(), comment: '', spotter: '', source: '', skimmer: false, qrt: false };
assert.equal(chasedOn(l, sp)?.id, 'US-1234');
const a = defaultAlerts();
assert.equal(alertReason(sp, a, { newDxcc: () => false, newPark: () => false, chased: (s) => chasedOn(l, s)?.id ?? null }), 'To chase US-1234', 'spotted: an alert');
const after = new Date(Date.now() + 60_000).toISOString(), before = new Date(Date.now() - 86_400_000).toISOString();
const r = pruneWorked(l, [{ call: 'N0XYZ', theirSig: 'POTA', theirRef: 'US-1234', timeOn: after }]);
assert.deepEqual(r.worked.map((c) => c.ref), ['US-1234'], 'worked: off the list');
assert.equal(r.left.length, 1);
// Worked before it went on the list (wanted again, on another band say): it stays until a new QSO.
const r2 = pruneWorked(l, [{ call: 'N0XYZ', theirSig: 'POTA', theirRef: 'US-1234', timeOn: before }]);
assert.equal(r2.worked.length, 0, 'a QSO from before it was added leaves it on the list');
console.log('PASS  to-chase list: mark, alert, off when worked');
