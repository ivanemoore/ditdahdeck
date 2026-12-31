// The backup reminder (src/backup.ts backupNudge): two weeks with no backup and no sync, only when the log changed.
import assert from 'node:assert/strict';
import { backupNudge } from '../src/backup';
const now = Date.parse('2027-01-20T12:00:00Z'), day = 86_400_000, iso = (t: number) => new Date(t).toISOString();
const off = { on: false, lastAt: 0 };
assert.equal(backupNudge({ last: '', lastHash: '' }, 'h', 0, off, now), null, 'an empty log: nothing to say');
assert.equal(backupNudge({ last: '', lastHash: '' }, 'h', 5, off, now), Infinity, 'never backed up: remind');
assert.equal(backupNudge({ last: iso(now - 3 * day), lastHash: 'x' }, 'h', 5, off, now), null, 'backed up 3 days ago: fine');
assert.equal(Math.round(backupNudge({ last: iso(now - 20 * day), lastHash: 'x' }, 'h', 5, off, now)!), 20, '20 days: remind');
assert.equal(backupNudge({ last: iso(now - 20 * day), lastHash: 'h' }, 'h', 5, off, now), null, 'nothing changed since that backup: fine');
assert.equal(backupNudge({ last: iso(now - 20 * day), lastHash: 'x' }, 'h', 5, { on: true, lastAt: now - day }, now), null, 'synced yesterday: fine');
assert.ok(backupNudge({ last: iso(now - 20 * day), lastHash: 'x' }, 'h', 5, { on: false, lastAt: now - day }, now) !== null, 'sync turned off: an old sync doesn\'t count');
assert.equal(backupNudge({ last: '', lastHash: '', snooze: iso(now + day) }, 'h', 5, off, now), null, 'In a week: quiet until then');
assert.equal(backupNudge({ last: '', lastHash: '', remind: false }, 'h', 5, off, now), null, "Don't remind me");
console.log('PASS  backup reminder: two weeks without a backup or sync, when the log changed');
