// Hunted lists for other programs: references picked out of an export by their format.
import assert from 'node:assert/strict';
import { parseHuntedRefs } from '../src/refs/huntedrefs';
const sota = 'Date,Time,Callsign,Summit,Points\n2026-05-01,15:00,N0XYZ,W7A/MN-001,6\n2026-05-02,16:00,N0ABC,w7a/aw-020,8\n2026-05-03,16:10,N0ABC,W7A/MN-001,6\n';
assert.deepEqual(parseHuntedRefs(sota, 'SOTA'), ['W7A/MN-001', 'W7A/AW-020']);
assert.deepEqual(parseHuntedRefs('KFF-1234;N0XYZ;2026\nGFF-0012', 'WWFF'), ['KFF-1234', 'GFF-0012']);
assert.deepEqual(parseHuntedRefs('US-GA-7467, US-0001', 'PARC'), ['US-GA-7467', 'US-0001']);
assert.deepEqual(parseHuntedRefs('anything', 'LLOTA'), [], 'no format: nothing');
console.log('PASS  hunted lists for other programs: references found by format');
