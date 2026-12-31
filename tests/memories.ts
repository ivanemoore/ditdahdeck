// Frequency memories.
import assert from 'node:assert/strict';
import { addMemory, memoriesByBand, suggestMemName } from '../src/memories';
let l = addMemory([], { name: 'My CW spot', hz: 14_062_000, mode: 'CW' });
l = addMemory(l, { name: 'Net', hz: 7_238_000, mode: 'LSB' });
l = addMemory(l, { name: 'QRP', hz: 7_030_000, mode: 'CW' });
l = addMemory(l, { name: 'WWV', hz: 10_000_000, mode: 'AM' });
l = addMemory(l, { name: 'Renamed', hz: 14_062_010, mode: 'CW' });
assert.equal(l.length, 4, 'saving the same frequency and mode again renames it');
assert.equal(l.find((m) => m.hz === 14_062_000)!.name, 'Renamed');
const g = memoriesByBand(l);
assert.deepEqual(g.map((x) => x.band), ['40 m', '20 m', 'Other'], `grouped by band in order (${g.map((x) => x.band)})`);
assert.deepEqual(g[0].items.map((m) => m.name), ['QRP', 'Net']);
assert.equal(suggestMemName(14_062_000, 'CW'), '14.062 CW');
console.log('PASS  frequency memories: add, rename, by band');
