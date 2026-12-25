// Putting logged QSOs in an activation after the fact.
import assert from 'node:assert/strict';
import { actsLabel, actsOf, assignActivation, cleanActs, inOtherActivation, pastActivations } from '../src/log/assignact';
import type { Qso } from '../src/log/qso';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const q = (id: string, day: string, extra: Partial<Qso> = {}): Qso => ({ id, timeOn: `${day}T15:00:00Z`, call: `K${id}AA`, freqHz: 14_074_000, mode: 'FT8', rstSent: '-10', rstRcvd: '-10', myCall: 'K7STY', ...extra });

await t('reads an activation from myActs, or from mySig/myRef (older QSOs and n-fers)', () => {
  assert.deepEqual(actsOf(q('1', '2026-12-20', { mySig: 'POTA', myRef: 'US-4432, US-4433' })), [{ sig: 'POTA', ref: 'US-4432' }, { sig: 'POTA', ref: 'US-4433' }]);
  assert.deepEqual(actsOf(q('2', '2026-12-20')), []);
  assert.equal(actsLabel([{ sig: 'POTA', ref: 'US-4432' }, { sig: 'POTA', ref: 'US-4433' }, { sig: 'SOTA', ref: 'W7A/MN-001' }]), 'POTA US-4432, US-4433 + SOTA W7A/MN-001');
});

await t('puts QSOs in an activation the way the log bar writes it, and takes them out', () => {
  const list = [q('1', '2026-12-25'), q('2', '2026-12-25', { mySig: 'POTA', myRef: 'US-0001', myActs: [{ sig: 'POTA', ref: 'US-0001' }] })];
  const acts = [{ sig: 'POTA', ref: 'US-4432' }, { sig: 'POTA', ref: 'US-4433' }];
  assert.equal(inOtherActivation(list, acts).length, 1);
  assert.equal(assignActivation(list, acts), 2);
  assert.equal(list[0].mySig, 'POTA'); assert.equal(list[0].myRef, 'US-4432, US-4433');
  assert.deepEqual(list[1].myActs, acts);
  assert.equal(assignActivation(list, acts), 0); // already there
  assert.equal(assignActivation([list[0]], []), 1);
  assert.equal(list[0].mySig, undefined); assert.equal(list[0].myRef, undefined); assert.equal(list[0].myActs, undefined);
});

await t('lists the activations in the log, newest first, one per references and day', () => {
  const a = { mySig: 'POTA', myRef: 'US-4432', myActs: [{ sig: 'POTA', ref: 'US-4432' }] };
  const log = [q('1', '2026-12-20', a), q('2', '2026-12-20', a), q('3', '2026-12-24', a), q('4', '2026-12-24'), q('5', '2026-12-22', { mySig: 'SOTA', myRef: 'W7A/MN-001' })];
  const p = pastActivations(log);
  assert.deepEqual(p.map((x) => [x.day, x.label, x.count]), [['2026-12-24', 'POTA US-4432', 1], ['2026-12-22', 'SOTA W7A/MN-001', 1], ['2026-12-20', 'POTA US-4432', 2]]);
});

await t('cleans up typed references', () => {
  assert.deepEqual(cleanActs([{ sig: 'pota', ref: ' us-4432 ' }, { sig: 'POTA', ref: 'US-4432' }, { sig: 'POTA', ref: '' }, { sig: 'WWFF', ref: 'kff-1234' }]), [{ sig: 'POTA', ref: 'US-4432' }, { sig: 'WWFF', ref: 'KFF-1234' }]);
});

console.log(fails ? `${fails} FAILED` : 'All activation-assignment tests passed');
process.exit(fails ? 1 : 0);
