// CW contest / run mode: presets from the calendar, serials, dupes, the exchange in macros.
import assert from 'node:assert/strict';
import { contestDupe, cwContestPresets, defaultContest, fmtNr } from '../src/cwcontest';
import { defaults, expandMacro } from '../src/settings';
import type { Qso } from '../src/log/qso';
assert.equal(fmtNr(7), '007'); assert.equal(fmtNr(1234), '1234');
const p = cwContestPresets('AZ');
assert.ok(p.length > 3, `CW contests on the calendar (${p.length})`);
assert.ok(p.every((x) => !/\{SERIAL\}|\{CALL\}/.test(x.sent)), 'templates use {NR} and {MYCALL}');
const s = { ...defaults(), myCall: 'N0CALL', myState: 'AZ' };
assert.equal(expandMacro('{CALL} 5NN {NR} {STATE}', s, { CALL: 'N0XYZ', NR: fmtNr(12) }), 'N0XYZ 5NN 012 AZ');
const c = { ...defaultContest(), on: true, since: '2026-12-30T00:00:00Z' };
const q = (call: string, t: string, hz: number): Qso => ({ id: call + t, call, timeOn: t, freqHz: hz, mode: 'CW', rstSent: '599', rstRcvd: '599', myCall: 'N0CALL' });
const log = [q('N0XYZ', '2026-12-30T01:00:00Z', 14_030_000), q('N0ABC', '2026-12-29T01:00:00Z', 14_030_000)];
assert.ok(contestDupe(log, c, 'n0xyz', 14_040_000), 'same call, band, mode since it started: a dupe');
assert.equal(contestDupe(log, c, 'N0XYZ', 7_030_000), undefined, 'another band: not a dupe');
assert.equal(contestDupe(log, c, 'N0ABC', 14_030_000), undefined, 'before the contest started: not a dupe');
// Every mode: the report in the exchange follows the mode; what's logged as sent leaves it out.
{
  const { exchangeFor, modeKind, stxOf } = await import('../src/cwcontest');
  assert.equal(modeKind('SSB'), 'phone'); assert.equal(modeKind('CW-R'), 'cw'); assert.equal(modeKind('RTTY'), 'digi');
  assert.equal(exchangeFor('5NN 042', 'phone'), '59 042'); assert.equal(exchangeFor('5NN 042', 'digi'), '599 042'); assert.equal(exchangeFor('5NN AZ', 'cw'), '5NN AZ');
  assert.equal(stxOf('59 042'), '042'); assert.equal(stxOf('599 AZ'), 'AZ'); assert.equal(stxOf('5NN 7'), '7');
  assert.ok(contestDupe([q('N0XYZ', '2026-12-30T01:00:00Z', 14_030_000)], c, 'N0XYZ', 14_250_000, 'SSB') === undefined, 'worked on CW, now on SSB: not a dupe');
}
console.log('PASS  contest mode: presets, serials, dupes, exchange; the exchange in each mode');
