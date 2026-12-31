// Reference look-ups ask Spothole in the form it keeps: an ARLHS light typed "USA-640" is looked up as "USA 640",
// a WLOTA "1087" as "LH-1087", a USI "ME015S" as "ME015" (Spothole's look-up finds nothing for the other spellings).
import assert from 'node:assert/strict';
const asked: string[] = [];
(globalThis as unknown as { fetch: unknown }).fetch = async (url: string) => { asked.push(url); return new Response(JSON.stringify({ name: 'Test light' }), { status: 200 }); };
const { lookupRef } = await import('../src/spots/refs');
await lookupRef('ARLHS', 'USA-640');
await lookupRef('WLOTA', '1087');
await lookupRef('USI', 'ME015S');
await lookupRef('POTA', 'us-0001');
const ids = asked.map((u) => decodeURIComponent(/id=([^&]+)/.exec(u)![1]));
assert.deepEqual(ids, ['USA 640', 'LH-1087', 'ME015', 'US-0001'], ids.join(' | '));
assert.equal((await lookupRef('BOTA', 'Mission Beach')).status, 'found', 'BOTA: a beach name is fine (no list to check against)');
assert.equal(asked.length, 4, 'and nothing is asked for it');
console.log('PASS  reference look-ups use Spothole\'s spelling (USA 640, LH-1087, ME015)');
