// The un-key command per radio (Android transmit watchdog).
import assert from 'node:assert/strict';
import { unkeyBytes } from '../src/radio/unkey';
const s = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);
assert.equal(s(unkeyBytes('ft710')), 'TX0;'); assert.equal(s(unkeyBytes('kx3')), 'RX;'); assert.equal(s(unkeyBytes('qmx')), 'TQ0;');
assert.deepEqual([...unkeyBytes('ic7300')!], [0xfe, 0xfe, 0x94, 0xe0, 0x1c, 0x00, 0x00, 0xfd]);
assert.deepEqual([...unkeyBytes('g90', 0x88)!], [0xfe, 0xfe, 0x88, 0xe0, 0x1c, 0x00, 0x00, 0xfd], 'a changed CI-V address');
assert.deepEqual([...unkeyBytes('ft817')!], [0, 0, 0, 0, 0x88]);
assert.equal(unkeyBytes('rigctld'), null); assert.equal(unkeyBytes('manual'), null);
console.log('PASS  un-key command for each radio');
