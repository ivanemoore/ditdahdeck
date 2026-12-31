// Scheduled activation reminders (src/schedremind.ts): 10 minutes before, or during it; once; not when already activating.
import assert from 'node:assert/strict';
import { dueSchedule, remindText, toldKey } from '../src/schedremind';
import type { SavedPlan } from '../src/plan';

const now = Date.parse('2027-01-02T16:00:00Z');
const plan = (id: string, minsFromNow: number, extra: Partial<SavedPlan> = {}): SavedPlan => ({ id, sig: 'POTA', ref: 'US-1234', name: 'Somewhere SP', lat: 33, lon: -112, grid: 'DM43', start: new Date(now + minsFromNow * 60_000).toISOString(), minutes: 120, modes: ['SSB'], comment: '', ...extra });
const none = new Set<string>();
assert.equal(dueSchedule([plan('a', 30)], now, none, []), null, '30 minutes away: not yet');
const d = dueSchedule([plan('a', 8)], now, none, []);
assert.equal(d?.plan.id, 'a', '8 minutes away: remind');
assert.equal(remindText(d!.plan, d!.startsIn, () => '09:08'), 'Your POTA US-1234 (Somewhere SP) activation starts at 09:08, in 8 minutes.');
assert.equal(dueSchedule([plan('a', -20)], now, none, [])?.plan.id, 'a', 'opened 20 minutes into it: still reminded');
assert.match(remindText(plan('a', -20), -20 * 60_000, () => '08:40'), /was planned to start at 08:40/);
assert.equal(dueSchedule([plan('a', -70)], now, none, []), null, 'over an hour in: no reminder');
assert.equal(dueSchedule([plan('a', 5)], now, new Set([toldKey(plan('a', 5))]), []), null, 'once only');
assert.equal(dueSchedule([plan('a', 5)], now, none, [{ sig: 'POTA', ref: 'us-1234' }]), null, 'already activating it: no reminder');
assert.equal(dueSchedule([plan('a', 5, { ref: '', sig: '' })], now, none, []), null, 'a schedule with no reference: nothing to start');
assert.equal(dueSchedule([plan('b', 9), plan('a', 3)], now, none, [])?.plan.id, 'a', 'the soonest first');
assert.match(remindText(plan('c', 5, { also: [{ sig: 'WWFF', ref: 'KFF-1234' }] }), 5 * 60_000, () => '09:05'), /POTA US-1234 \+ WWFF KFF-1234/);
console.log('PASS  scheduled activation reminders: when, once, not when already activating');
