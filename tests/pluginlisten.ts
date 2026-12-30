// Capacitor's addListener can return the handle itself instead of a Promise; on Android that made the FCC download
// fail with "addListener(...).catch is not a function". listen() must work with a handle, a Promise, and a throw.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { subscribe as listen } from '../src/android';

let removed = 0;
const handle = { remove: () => { removed++; } };
const got: string[] = [];
const sync = await listen({ addListener: (_e: string, cb: (v: string) => void) => { cb('a'); return handle; } }, 'x', (v: string) => got.push(v));
assert.equal(sync, handle);
const prom = await listen({ addListener: (_e: string, cb: (v: string) => void) => { cb('b'); return Promise.resolve(handle); } }, 'x', (v: string) => got.push(v));
assert.equal(prom, handle);
assert.equal(await listen({ addListener: () => { throw new Error('no'); } }, 'x', () => undefined), null);
assert.equal(await listen({ addListener: () => Promise.reject(new Error('no')) }, 'x', () => undefined), null);
assert.deepEqual(got, ['a', 'b']);
sync?.remove(); assert.equal(removed, 1);
// No code may chain .catch straight onto addListener again.
for (const f of ['src/android.ts', 'src/platform.ts', 'src/nativeaudio.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /addListener\([^;]*\)\.catch/, f);
console.log('PASS  plugin listeners work whether addListener returns a handle or a Promise');
