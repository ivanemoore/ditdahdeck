// The contest engine: WPX prefixes, exchange checks, dupes by each contest's rule, multipliers, points, score,
// rate, the PRO contests' 5-minute band rule, operating time and "worked on other bands".
import assert from 'node:assert/strict';
import { loadDxcc } from '../src/dxcc';
import { bandChangeWarning, contestQsos, exchToQso, findDupe, joinExch, newMults, opTime, qsoPoints, rate, score, splitExch, workedOn } from '../src/contest/engine';
import { RULES, checkField, fieldsFor, rulesFor } from '../src/contest/rules';
import { wpxPrefix } from '../src/contest/wpx';
import type { Qso } from '../src/log/qso';

await loadDxcc();
// WPX prefixes (CQ WPX rules).
for (const [c, p] of [['N8BJQ', 'N8'], ['WB2OSZ', 'WB2'], ['2E0ABC', '2E0'], ['9A1A', '9A1'], ['YT2000A', 'YT2000'], ['RAEM', 'RA0'], ['VE3/K7STY', 'VE3'],
  ['K7STY/6', 'K6'], ['PA/K7STY', 'PA0'], ['K7STY/P', 'K7'], ['KH6/K7STY/P', 'KH6'], ['S57DX', 'S57'], ['K7STY/QRP', 'K7']] as const) assert.equal(wpxPrefix(c), p, c);

// Exchange checks.
const f = (kind: string, optional = false) => ({ kind, label: kind, optional }) as never;
assert.equal(checkField(f('nr'), '042'), ''); assert.ok(checkField(f('nr'), '4A'));
assert.equal(checkField(f('stateprov'), 'az'), ''); assert.equal(checkField(f('stateprov'), 'PQ'), '', 'old province codes'); assert.ok(checkField(f('stateprov'), 'XX'));
assert.equal(checkField(f('nrOrState'), 'MA'), ''); assert.equal(checkField(f('nrOrState'), '123'), ''); assert.ok(checkField(f('nrOrState'), 'ZZ'));
assert.ok(checkField(f('zone'), '41')); assert.equal(checkField(f('grid'), 'dm43'), ''); assert.ok(checkField(f('grid'), 'DM4'));
assert.equal(checkField(f('section'), 'AZ'), ''); assert.ok(checkField(f('section'), 'ZZ')); assert.equal(checkField(f('fdclass'), '3A'), ''); assert.ok(checkField(f('wfdclass'), '3A'));
assert.equal(checkField(f('qth', true), ''), '', 'an optional field may be empty'); assert.ok(checkField(f('name'), ''), 'a required one may not');
assert.equal(checkField(f('power'), 'KW'), ''); assert.equal(checkField(f('power'), '100'), '');

// Exchange split, join and what it tells the log.
const naqp = fieldsFor(RULES['NAQP-CW'], 'AZ');
assert.deepEqual(splitExch(naqp, 'BOB MA'), ['BOB', 'MA']); assert.deepEqual(splitExch(naqp, 'HANS'), ['HANS', '']);
assert.equal(joinExch(['bob', ' ma ']), 'BOB MA');
assert.deepEqual(exchToQso(naqp, ['BOB', 'MA']), { name: 'Bob', state: 'MA' });
assert.deepEqual(exchToQso(RULES['CQ-WW-CW'].fields, ['5']), { cqz: 5 });
// ARRL DX: a US station receives power, a DX station receives the state.
assert.equal(fieldsFor(RULES['ARRL-DX-CW'], 'AZ')[0].kind, 'power'); assert.equal(fieldsFor(RULES['ARRL-DX-CW'], '')[0].kind, 'stateprov');
// A contest without its own rules: fields from its exchange template.
assert.deepEqual(rulesFor('MY-CONTEST', '5NN {NR} {STATE}').fields.map((x) => x.kind), ['nr', 'qth']);

const me = { call: 'K7STY', grid: 'DM43', state: 'AZ' };
let n = 0;
const q = (call: string, min: number, khz: number, mode: string, srx = '', extra: Partial<Qso> = {}): Qso =>
  ({ id: String(n++), call, timeOn: new Date(Date.UTC(2027, 11, 4, 12, min)).toISOString(), freqHz: khz * 1000, mode, rstSent: '599', rstRcvd: '599', myCall: 'K7STY', srx, contestId: 'PRO-CW-CONTEST', ...extra });

// PRO CW: dupes once per band; prefixes per band (not your own country); 1 point in the US, 2 elsewhere.
{
  const r = RULES['PRO-CW-CONTEST'];
  const log = [q('YO2RR', 0, 14025, 'CW', '001'), q('W1AW', 2, 14030, 'CW', '002'), q('YO2RR', 4, 14010, 'CW', '003'), q('YO2RR', 10, 7010, 'CW', '004'), q('DL1ABC', 12, 7012, 'CW', '005')];
  const s = score(r, log, me);
  assert.equal(s.dupes, 1, 'YO2RR twice on 20 m: one dupe');
  assert.equal(s.qsos, 4);
  assert.equal(s.points, 2 + 1 + 2 + 2, 'YO and DL 2 points, W1AW 1');
  assert.equal(s.mults, 3, 'YO2 on 20 and on 40, DL1 on 40; W1 is in your own country');
  assert.equal(s.score, 7 * 3);
  assert.ok(findDupe(r.dupe, log, 'yo2rr', 14_050_000, 'CW'));
  assert.equal(findDupe(r.dupe, log, 'W1AW', 7_020_000, 'CW'), undefined, 'another band: not a dupe');
  assert.deepEqual(newMults(r, log, q('YO3XYZ', 20, 14020, 'CW'), me), [{ label: 'Prefixes', value: 'YO3' }]);
  assert.deepEqual(newMults(r, log, q('YO2ABC', 20, 14020, 'CW'), me), [], 'YO2 already on 20 m');
  assert.deepEqual(workedOn(log, 'YO2RR'), ['20 CW', '40 CW']);
  // 5-minute band rule: 40 m since minute 10; at minute 13, logging on 20 m breaks it; at 15 it's fine.
  const at = (min: number) => Date.UTC(2027, 11, 4, 12, min);
  assert.match(bandChangeWarning(r, log, 14_020_000, 'CW', at(13)), /5 min/);
  assert.equal(bandChangeWarning(r, log, 14_020_000, 'CW', at(15)), '');
  assert.equal(bandChangeWarning(r, log, 7_020_000, 'CW', at(11)), '', 'same band: fine');
  assert.equal(rate(log, at(12), 60), 5 * 60 / 60);
  assert.equal(rate(log, at(12), 10), Math.round(4 * 6), 'the last 10 minutes');
}
// PRO DIGI: dupes per band and mode.
assert.equal(findDupe(RULES['PRO-DIGI-CONTEST'].dupe, [q('YO2RR', 0, 14080, 'RTTY')], 'YO2RR', 14_070_000, 'PSK63'), undefined, 'RTTY then PSK63 on 20 m: both count');
// RTTY Roundup: states and provinces, and countries other than the US and Canada, once each; 1 point a QSO.
{
  const r = RULES['ARRL-RTTY'];
  const log = [q('W1AW', 0, 14080, 'RTTY', 'CT'), q('VE3ABC', 1, 14081, 'RTTY', 'ON'), q('DL1ABC', 2, 14082, 'RTTY', '015'), q('K1ABC', 3, 7080, 'RTTY', 'CT'), q('W1AW', 4, 14085, 'FT8', 'CT')];
  const s = score(r, log, me);
  assert.equal(s.dupes, 1, 'W1AW on 20 m again, in FT8: a dupe (once per band, whatever the mode)');
  assert.equal(s.mults, 3, 'CT, ON and Germany; CT again on 40 m adds nothing');
  assert.equal(s.score, 4 * 3);
}
// CQ WW: 0 points in your own country, 2 within North America, 3 to another continent.
{
  const r = RULES['CQ-WW-CW'], fl = r.fields;
  assert.equal(qsoPoints(r.points!, q('W1AW', 0, 14025, 'CW', '5'), fl, me), 0);
  assert.equal(qsoPoints(r.points!, q('VE3ABC', 0, 14025, 'CW', '4'), fl, me), 2);
  assert.equal(qsoPoints(r.points!, q('DL1ABC', 0, 14025, 'CW', '14'), fl, me), 3);
}
// FT4 Field Day: 1 point a km between grid centres, 10 in your own square.
{
  const r = RULES['FT4-FIELD-DAY'], fl = r.fields;
  assert.equal(qsoPoints(r.points!, q('N0XYZ', 0, 14080, 'FT4', 'DM43'), fl, me), 10);
  const km = qsoPoints(r.points!, q('N0XYZ', 0, 14080, 'FT4', 'EN34'), fl, me)!;
  assert.ok(km > 1900 && km < 2050, `DM43 to EN34 ≈ 1,970 km (${km})`);
}
// Operating time: off times of 30 minutes or more don't count.
{
  const log = [q('A1A', 0, 14000, 'CW'), q('A1B', 20, 14000, 'CW'), q('A1C', 70, 14000, 'CW'), q('A1D', 80, 14000, 'CW')];
  assert.deepEqual(opTime(log, 30), { onMin: 30, offs: 1 });
}
// Only this contest's QSOs since it started.
assert.equal(contestQsos([q('A1A', 0, 14000, 'CW'), { ...q('A1B', 1, 14000, 'CW'), contestId: 'OTHER' }], 'PRO-CW-CONTEST', '2027-12-04T00:00:00Z').length, 1);
assert.equal(contestQsos([q('A1A', 0, 14000, 'CW')], 'PRO-CW-CONTEST', '2027-12-04T12:00:40.000Z').length, 1, 'logged at 12:00 (whole minutes) after a start at 12:00:40: counts');
// Call history (N1MM's format) and, without a file, the call's earlier QSO in the same contest.
{
  const { parseCallHistory, historyFor } = await import('../src/contest/callhistory');
  const m = parseCallHistory('# NAQP\n!!Order!!,Call,Name,State,CK\nK7STY,Ivan,AZ,85\nW1AW,Hiram,CT,\nbad line\n');
  assert.equal(m.size, 2); assert.deepEqual(m.get('K7STY'), { CALL: 'K7STY', NAME: 'IVAN', STATE: 'AZ', CK: '85' });
  const naqpF = RULES['NAQP-CW'].fields;
  assert.deepEqual(historyFor('N0XYZ', naqpF, 'NAQP-CW', [{ ...q('N0XYZ', 0, 14025, 'CW', 'BOB MN'), contestId: 'NAQP-CW' }]), ['BOB', 'MN'], 'from an earlier NAQP QSO');
  assert.deepEqual(historyFor('N0XYZ', RULES['PRO-CW-CONTEST'].fields, 'PRO-CW-CONTEST', [q('N0XYZ', 0, 14025, 'CW', '042')]), [''], 'never a serial number');
}
// N1MM's UDP messages: a contactinfo with the QSO, and RadioInfo in tens of hertz.
{
  const { contactInfoXml, radioInfoXml } = await import('../src/net/n1mmudp');
  const x = contactInfoXml({ ...q('YO2RR', 0, 14025.5, 'CW', '017'), stx: '004', id: 'abc-1' }, { contestName: 'PRO-CW-CONTEST', points: 2, isMult: true, station: 'DitDahDeck' });
  for (const want of ['<contactinfo>', '<call>YO2RR</call>', '<band>14</band>', '<rxfreq>1402550</rxfreq>', '<wpxprefix>YO2</wpxprefix>', '<sntnr>4</sntnr>', '<rcvnr>17</rcvnr>', '<points>2</points>', '<ismultiplier1>1</ismultiplier1>', '<timestamp>2027-12-04 12:00:00</timestamp>'])
    assert.ok(x.includes(want), want);
  const r = radioInfoXml({ freqHz: 7_030_000, mode: 'CW', tx: true, call: 'K7STY', station: 'DitDahDeck', radioName: 'FT-710', connected: true, running: true });
  assert.ok(r.includes('<Freq>703000</Freq>') && r.includes('<IsTransmitting>True</IsTransmitting>') && r.includes('<IsRunning>True</IsRunning>'));
}
console.log('PASS  contest engine: WPX prefixes, exchange checks, dupes, multipliers, points, score, rate, band rule, operating time, call history, N1MM messages');
