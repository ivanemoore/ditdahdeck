// Where to put the station you're working on the map when its messages carry no grid (Dec 2026: hunting W1AW/4FL,
// which can't send a grid, showed nothing): a US state named in a "/<digit><state>" suffix; the callbook only for a
// plain call (W1AW's own address isn't where W1AW/4FL is).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { callbookPlace, stateSuffixLatLon } from '../src/calllocation';

const fl = stateSuffixLatLon('W1AW/4FL')!;
assert.ok(fl[0] > 24 && fl[0] < 31 && fl[1] > -88 && fl[1] < -80, `W1AW/4FL is in Florida (${fl})`);
assert.ok(stateSuffixLatLon('w1aw/7az')![1] < -109, 'W1AW/7AZ is in Arizona');
assert.equal(stateSuffixLatLon('W1AW/4XX'), null);
assert.equal(stateSuffixLatLon('N0CALL'), null);
assert.ok(callbookPlace('N0CALL') && callbookPlace('N0CALL/P') && callbookPlace('N0CALL/QRP'));
assert.ok(!callbookPlace('W1AW/4FL') && !callbookPlace('VE3/N0CALL') && !callbookPlace('N0CALL/7'));
assert.match(readFileSync('src/ui/mappane.ts', 'utf8'), /stateSuffixLatLon\(qsoTarget\.call\)/);
console.log('PASS  the station you\'re working is placed on the map without a grid');
