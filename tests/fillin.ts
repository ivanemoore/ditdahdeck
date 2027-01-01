// Filling in QSOs logged offline, and changing my grid afterwards (Jan 2027: "OA4DOS" logged offline with no name,
// QTH or grid; a grid forgotten before the first contacts).
import assert from 'node:assert/strict';
import { autoFillCandidates, fillFrom, fillMissing, missingDetails, normGrid, qsosUnderOldGrid, withMyGrid, type FillAnswer } from '../src/log/fillin';
import type { Qso } from '../src/log/qso';

const now = Date.parse('2027-01-01T04:00:00Z');
const q = (o: Partial<Qso>): Qso => ({ id: Math.random().toString(36).slice(2), timeOn: '2027-01-01T00:16:00Z', call: 'OA4DOS', freqHz: 14_077_000, mode: 'FT8', rstSent: '-15', rstRcvd: '-18', myCall: 'K7STY', ...o });

// What needs filling.
assert.ok(missingDetails(q({})), 'nothing from the callbook');
assert.ok(!missingDetails(q({ name: 'Jose', country: 'Peru', grid: 'FH17' })), 'name, place and grid: complete');
assert.ok(missingDetails(q({ name: 'Jose', country: 'Peru' })), 'no grid');

// Only empty fields are filled; what the operator typed stays.
{
  const { qso, filled } = fillFrom(q({ name: 'Pepe', distKm: 5 }), { name: 'Jose Perez', qth: 'Lima', country: 'Peru', grid: 'fh17mw', lat: -12.1, lon: -77.0, dxcc: 136 }, '2027-01-01T05:00:00Z');
  assert.equal(qso.name, 'Pepe', 'a typed name is kept');
  assert.equal(qso.qth, 'Lima'); assert.equal(qso.country, 'Peru'); assert.equal(qso.grid, 'FH17mw'); assert.equal(qso.dxcc, 136);
  assert.equal(qso.lat, -12.1, 'the callbook position goes with its grid');
  assert.equal(qso.distKm, undefined, 'the distance is worked out again');
  assert.equal(qso.lookedUp, '2027-01-01T05:00:00Z');
  assert.deepEqual(filled.sort(), ['country', 'dxcc', 'grid', 'qth']);
}
{
  const orig = q({ grid: 'FH17' });
  const { qso } = fillFrom(orig, { grid: 'FH16' });
  assert.equal(qso.grid, 'FH17', 'a grid from the FT8 exchange is kept'); assert.equal(orig.lookedUp, undefined, 'the original QSO object is untouched (undo keeps it)');
}

// Automatic candidates: this device's QSOs of the last two weeks, not looked up since.
{
  const list = [q({}), q({ timeOn: '2026-12-01T00:00:00Z' }), q({ lookedUp: '2027-01-01T01:00:00Z' }), q({ name: 'A', country: 'B', grid: 'FH17' })];
  assert.deepEqual(autoFillCandidates(list, now).map((x) => x.id), [list[0].id]);
}

// The batch: one look-up per call, a not-found marks it done, three failures in a row stop (still offline).
{
  const calls: string[] = [];
  const look = async (c: string): Promise<FillAnswer> => { calls.push(c); return c === 'OA4DOS' ? { name: 'Jose', grid: 'FH17' } : c === 'N0XYZ' ? 'notfound' : 'failed'; };
  const out: Qso[] = [];
  const r = await fillMissing([q({}), q({}), q({ call: 'N0XYZ' })], look, (x) => out.push(x));
  assert.deepEqual(calls, ['OA4DOS', 'N0XYZ'], 'the same call is looked up once');
  assert.equal(r.filled, 2); assert.equal(r.notFound, 1); assert.equal(out.length, 3);
  assert.ok(out.every((x) => x.lookedUp), 'each answered QSO is marked');
  const r2 = await fillMissing([q({ call: 'N0CALL' }), q({ call: 'N1CALL' }), q({ call: 'N2CALL' }), q({ call: 'N3CALL' })], look, () => undefined);
  assert.ok(r2.stopped && r2.failed === 3 && r2.checked === 3, 'offline: stops after three failures, nothing marked');
}

// My grid.
assert.equal(normGrid('dm43CF'), 'DM43cf'); assert.equal(normGrid('DM4'), ''); assert.equal(normGrid('ZZ99'), '');
{
  const a = q({ myGrid: 'DM33', distKm: 100 });
  const b = withMyGrid(a, 'dm43gl')!;
  assert.equal(b.myGrid, 'DM43gl'); assert.equal(b.distKm, undefined); assert.equal(a.myGrid, 'DM33', 'a new object');
  assert.equal(withMyGrid(a, 'nope'), null);
  const list = [q({ myGrid: 'DM33' }), q({}), q({ myGrid: 'DM43' }), q({ myGrid: 'DM33', timeOn: '2026-12-30T00:00:00Z' })];
  assert.deepEqual(qsosUnderOldGrid(list, 'dm33', now - 12 * 3_600_000).map((x) => x.id), [list[0].id, list[1].id], 'the last 12 hours, the old grid or none');
}
console.log('PASS  fill in QSOs logged offline (empty fields only, once per call, stops when offline) and change my grid');
