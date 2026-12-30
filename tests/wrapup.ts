// Event and contest figures (progress and wrap-up).
import assert from 'node:assert/strict';
import { timeLeft, wrapLines, wrapStats } from '../src/wrapup';
import type { Qso } from '../src/log/qso';
const q = (call: string, t: string, hz: number, mode: string, extra: Partial<Qso> = {}): Qso => ({ id: call + t, call, timeOn: t, freqHz: hz, mode, rstSent: '59', rstRcvd: '59', myCall: 'N0CALL', ...extra });
const s = wrapStats([
  q('N0ABC', '2026-12-20T15:05:00Z', 14_250_000, 'SSB', { state: 'AZ' }), q('N0XYZ', '2026-12-20T15:20:00Z', 7_030_000, 'CW', { state: 'TX', theirSig: 'POTA', theirRef: 'US-0001' }),
  q('N0ABC', '2026-12-20T16:10:00Z', 7_030_000, 'CW', { state: 'AZ' }),
], () => 291);
assert.equal(s.qsos, 3); assert.equal(s.calls, 2); assert.deepEqual(s.bands, ['40', '20']); assert.deepEqual(s.modes, ['CW', 'SSB']);
assert.equal(s.countries, 1); assert.deepEqual(s.states, ['AZ', 'TX']); assert.deepEqual(s.refs, [{ sig: 'POTA', n: 1 }]);
assert.deepEqual(s.bestHour, { at: '2026-12-20T15:00Z', n: 2 });
assert.match(wrapLines(s).join('\n'), /3 QSOs with 2 stations[\s\S]*Bands: 40 m, 20 m[\s\S]*Best hour: 2 QSOs from 15:00 UTC/);
assert.equal(timeLeft(26 * 3600_000), '1 d 2 h'); assert.equal(timeLeft(0), '');
console.log('PASS  event and contest figures');
import { dueWrapups, runQsos } from '../src/ui/wrapup';
{
  const ev = { id: 'e1', name: '12 Days of Christmas', emoji: '🎄', start: '2026-12-14', end: '2026-12-25', calls: ['W2P', 'W2T'], bonus: [], goal: 2, enabled: true, alert: true, note: '' };
  const log = [q('W2P', '2026-12-20T15:05:00Z', 14_250_000, 'SSB'), q('N0ABC', '2026-12-20T15:06:00Z', 14_250_000, 'SSB')];
  const now = Date.parse('2026-12-27T12:00:00Z');
  const due = dueWrapups(log, [ev], {}, now).filter((e) => e.event);
  assert.equal(due.length, 1, 'an Event you worked a station in, over two days ago: a wrap-up is due');
  assert.equal(runQsos(due[0], log).length, 1, 'only its stations count');
  assert.equal(dueWrapups(log, [ev], { [due[0].key]: { shown: now } }, now).filter((e) => e.event).length, 0, 'shown once');
  assert.equal(dueWrapups([log[1]], [ev], {}, now).filter((e) => e.event).length, 0, 'not without QSOs in it');
  console.log('PASS  wrap-ups: due once, only with QSOs in the event');
}
