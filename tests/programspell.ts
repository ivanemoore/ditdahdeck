// Program names are spelled one way (Spothole's: "Tiles", "POTA", "DXpedition") wherever they come from: Put in an
// activation, an imported ADIF file, or a log saved before the fix. Dec 2026: Put in an activation → a new one →
// Tiles saved "TILES", and those QSOs didn't show under Tiles on the Air in Upload to online logbooks.
import assert from 'node:assert/strict';
const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
import { canonRef, canonSig, PROGRAMS } from '../src/programs';
import { actsOf, assignActivation, cleanActs } from '../src/log/assignact';
import { actsOf as fileActs, activationGroups } from '../src/actfiles';
import { adifToQso } from '../src/log/adif';
import { checkQsos } from '../src/storecheck';
import type { Qso } from '../src/log/qso';
import { load as loadSettings } from '../src/settings';

let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const qso = (extra: Partial<Qso> = {}): Qso => ({ id: Math.random().toString(36), call: 'N0CALL', timeOn: '2026-12-28T23:00:00Z', freqHz: 14074000, mode: 'FT8', rstSent: '-10', rstRcvd: '-12', myCall: 'N0XYZ', ...extra } as Qso);

t('every program in any case comes back in its usual spelling', () => {
  for (const p of PROGRAMS) for (const v of [p, p.toUpperCase(), p.toLowerCase(), ` ${p} `]) assert.equal(canonSig(v), p, v);
  assert.equal(canonSig('TOTA'), 'Tiles');
  assert.equal(canonSig('my_club'), 'MY_CLUB');
});
t('a Tiles reference is a grid square (DM43cf), others in capitals', () => {
  assert.equal(canonRef('TILES', 'dm43CF'), 'DM43cf');
  assert.equal(canonRef('POTA', 'us-4432'), 'US-4432');
});
t('Put in an activation → a new one → Tiles is saved as Tiles', () => {
  const acts = cleanActs([{ sig: 'Tiles', ref: 'DM43CF' }]);
  assert.deepEqual(acts, [{ sig: 'Tiles', ref: 'DM43cf' }]);
  const q = qso(); assignActivation([q], acts);
  assert.equal(q.mySig, 'Tiles');
  assert.equal(activationGroups([q], 'Tiles').length, 1);
});
t('QSOs already saved as TILES still group under Tiles for the upload', () => {
  const a = qso({ mySig: 'TILES', myRef: 'DM43CF', myActs: [{ sig: 'TILES', ref: 'DM43CF' }] });
  const b = qso({ mySig: 'TILES', myRef: 'DM43CF', timeOn: '2026-12-27T23:00:00Z' });
  assert.equal(fileActs(a)[0].sig, 'Tiles');
  assert.equal(actsOf(b)[0].sig, 'Tiles');
  assert.equal(activationGroups([a, b], 'Tiles').length, 2);
});
t('the log is put right when it loads', () => {
  const { qsos, repaired } = checkQsos([qso({ mySig: 'TILES', myActs: [{ sig: 'TILES', ref: 'DM43CF' }], theirSig: 'pota' })]);
  assert.equal(qsos[0].mySig, 'Tiles');
  assert.equal(qsos[0].myActs![0].sig, 'Tiles');
  assert.equal(qsos[0].theirSig, 'POTA');
  assert.equal(repaired, 0); // not reported as broken
});
t('an imported ADIF file with MY_SIG / SIG in capitals', () => {
  const q = adifToQso({ CALL: 'N0CALL', QSO_DATE: '20261228', TIME_ON: '2300', FREQ: '14.074', MODE: 'FT8', MY_SIG: 'TILES', MY_SIG_INFO: 'DM43CF', SIG: 'wwbota', SIG_INFO: 'B/G-0001' })!;
  assert.equal(q.mySig, 'Tiles');
  assert.equal(q.theirSig, 'WWBOTA');
});

t('the activation you\'re on, saved as TILES DM43CF, loads as Tiles DM43cf (self-spots to Tiles match on it)', () => {
  mem.set('ditdahdeck.settings.v1', JSON.stringify({ myCall: 'N0XYZ', activations: [{ sig: 'TILES', ref: 'DM43CF' }, { sig: 'pota', ref: 'us-4432' }] }));
  assert.deepEqual(loadSettings().activations, [{ sig: 'Tiles', ref: 'DM43cf' }, { sig: 'POTA', ref: 'US-4432' }]);
});
if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('All program-spelling checks passed');
