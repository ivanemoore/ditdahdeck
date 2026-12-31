// Activation timer: goal, re-spot nudges, leave-by.
import assert from 'node:assert/strict';
import { actGoal, hmm, leaveByMs, leaveByStage, respotReason } from '../src/acttimer';
assert.equal(actGoal(['POTA']), 10); assert.equal(actGoal(['SOTA']), 4); assert.equal(actGoal(['POTA', 'WWFF']), 44, 'the strictest');
const M = 60_000, now = 1e12;
const base = { now, qsoTimes: [now - 2 * M], lastSelfSpot: now - 20 * M, myLatestSpot: now - 20 * M, spotted: true };
assert.equal(respotReason(base), null, 'busy and freshly spotted: no nudge');
assert.equal(respotReason({ ...base, spotted: false }), 'not spotted yet');
assert.equal(respotReason({ ...base, qsoTimes: [now - 15 * M] }), 'quiet for 10 minutes');
assert.match(respotReason({ ...base, myLatestSpot: now - 35 * M })!, /30 minutes old/);
assert.match(respotReason({ ...base, myLatestSpot: null })!, /isn't on the list/);
assert.equal(respotReason({ ...base, lastSelfSpot: now - 3 * M, qsoTimes: [now - 30 * M] }), null, 'just re-spotted: wait');
// 30 QSOs in the first 30 minutes, then 1 in the last 10: the rate dropped.
const times = [...Array.from({ length: 30 }, (_, i) => now - 40 * M + i * M), now - 5 * M];
assert.match(respotReason({ ...base, qsoTimes: times })!, /rate dropped/);
assert.equal(hmm(75 * M), '1:15');
const at = leaveByMs('15:30', new Date(2026, 11, 30, 14, 0).getTime())!;
assert.equal(new Date(at).getHours(), 15);
assert.equal(leaveByStage(at, at - 20 * M), null); assert.equal(leaveByStage(at, at - 10 * M), 'soon'); assert.equal(leaveByStage(at, at + M), 'now');
assert.equal(leaveByMs('nope'), null);
console.log('PASS  activation timer: goal, re-spot nudges, leave by');
