import assert from 'node:assert/strict';
import { nameProblems, uniqueNames } from '../src/filenames';

let fails = 0;
const t = (name: string, fn: () => void) => { try { fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, (e as Error).message); } };

t('good names pass', () => assert.deepEqual(nameProblems(['K7STY@US-4432-20261224.adi', 'K7STY@KFF-4432 20261224.adi']), ['', '']));
t('duplicates flagged, ignoring case', () => assert.deepEqual(nameProblems(['a.adi', 'A.adi', 'b.adi']).map(Boolean), [true, true, false]));
t('bad characters, empty, no extension', () => {
  const p = nameProblems(['x/y.adi', '', 'log', 'ok.csv', '.adi']);
  assert.match(p[0], /\//); assert.equal(p[1], 'Needs a name'); assert.match(p[2], /extension/); assert.equal(p[3], ''); assert.match(p[4], /dot/);
});
t('uniqueNames adds (2), (3)', () => assert.deepEqual(uniqueNames(['a.adi', 'a.adi', 'A.adi', 'b.csv']), ['a.adi', 'a (2).adi', 'A (3).adi', 'b.csv']));
if (fails) process.exit(1);
