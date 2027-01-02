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
// Contest calls: the contest's own CQ (CQ PDC, CQ PRO CONTEST) from the calendar, in the keys; TEST otherwise.
{
  const { CONTEST_KEYS, DIGI_CONTEST_KEYS, ft8ContestWord, contestCq } = await import('../src/cwcontest');
  const pdc = p.find((x) => x.id === 'PRO-DIGI-CONTEST'), psc = p.find((x) => x.id === 'PRO-SSB-CONTEST'), pcc = p.find((x) => x.id === 'PRO-CW-CONTEST');
  assert.equal(pdc?.cq, 'PDC'); assert.equal(psc?.cq, 'PRO CONTEST'); assert.equal(pcc?.cq, 'PCC');
  assert.equal(pdc?.sent, '5NN {NR}', 'PDC: RST + serial');
  assert.ok(psc, 'the picker lists SSB and digital contests too (contest mode works in every mode)');
  assert.equal(p.find((x) => x.id === 'CQ-WW-CW')?.cq, 'TEST', 'a contest without its own call: CQ TEST');
  assert.equal(p.find((x) => x.id === 'ARRL-RTTY')?.cq, 'RU', 'RTTY Roundup: CQ RU (as WSJT-X)');
  const cq = (k: { label: string; text: string }[], cc: object | undefined, vars: Record<string, string> = {}) => expandMacro(k.find((x) => x.label === 'CQ')!.text, { ...s, cwContest: cc as never }, vars);
  assert.equal(cq(CONTEST_KEYS, { ...defaultContest(), on: true, cq: 'PCC' }), 'CQ PCC N0CALL N0CALL PCC');
  assert.equal(cq(CONTEST_KEYS, { ...defaultContest(), on: true }), 'CQ TEST N0CALL N0CALL TEST', 'no contest call: CQ TEST as before');
  assert.equal(cq(CONTEST_KEYS, undefined), 'CQ TEST N0CALL N0CALL TEST', 'old settings without a contest: CQ TEST');
  assert.equal(cq(DIGI_CONTEST_KEYS, { ...defaultContest(), on: true, cq: 'PDC' }), 'CQ PDC N0CALL N0CALL CQ');
  assert.equal(expandMacro(DIGI_CONTEST_KEYS.find((x) => x.label === 'TU')!.text, { ...s, cwContest: { ...defaultContest(), on: true, cq: 'pdc' } }, {}), 'TU N0CALL PDC');
  assert.equal(contestCq({ ...defaultContest(), cq: ' ' }), 'TEST');
  assert.equal(ft8ContestWord({ ...defaultContest(), on: true, cq: 'PDC' }), 'PDC', 'FT8/FT4 AUTO: CQ PDC');
  assert.equal(ft8ContestWord({ ...defaultContest(), on: true, cq: 'PRO CONTEST' }), '', 'too long for FT8: plain CQ');
  assert.equal(ft8ContestWord({ ...defaultContest(), on: true }), '', 'TEST: not used as the FT8 CQ word');
  assert.equal(ft8ContestWord({ ...defaultContest(), on: false, cq: 'PDC' }), '', 'contest mode off: nothing');
}
// Each panel lists its own mode's contests (the CW panel listed FT4 Field Day and PRO SSB).
{
  const ids = (k: 'cw' | 'phone' | 'digi') => cwContestPresets('AZ', k).map((x) => x.id);
  const cw = ids('cw'), ph = ids('phone'), dg = ids('digi');
  assert.ok(cw.includes('PRO-CW-CONTEST') && !cw.includes('PRO-SSB-CONTEST') && !cw.includes('FT4-FIELD-DAY') && !cw.includes('PRO-DIGI-CONTEST'), `CW panel: CW contests only (${cw.join(' ')})`);
  assert.ok(ph.includes('PRO-SSB-CONTEST') && !ph.includes('PRO-CW-CONTEST') && !ph.includes('FT4-FIELD-DAY'), 'SSB: phone contests only');
  assert.ok(dg.includes('PRO-DIGI-CONTEST') && dg.includes('ARRL-RTTY') && !dg.includes('FT4-FIELD-DAY') && !dg.includes('PRO-CW-CONTEST'), `keyboard digital: RTTY/PSK contests, not FT4-only ones (${dg.join(' ')})`);
}
console.log('PASS  contest mode: presets, serials, dupes, exchange; the exchange in each mode; contest calls; per-mode lists');
