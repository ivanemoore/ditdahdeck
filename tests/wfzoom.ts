// The Waterfall strip's view: starts with the selected frequency in the middle, zooms in steps, and keeps the view
// over the audio when not centring.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { viewWindow } from '../src/waterfall';

// JS8 at 300 Hz, full span, centring on: 300 Hz in the middle (the part below 0 Hz is dark).
assert.deepEqual(viewWindow(3000, 1, true, 300, 0), { lo: -1200, span: 3000 });
// Half span: 750 Hz either side.
assert.deepEqual(viewWindow(3000, 2, true, 1500, 0), { lo: 750, span: 1500 });
// No selected frequency (SSB): full span from 0, or stays where it was when zoomed.
assert.deepEqual(viewWindow(3000, 1, true, null, -500), { lo: 0, span: 3000 });
assert.deepEqual(viewWindow(3000, 4, true, null, 1000), { lo: 1000, span: 750 });
// Centring off: kept mostly over the audio.
assert.deepEqual(viewWindow(3000, 4, false, 300, -2000), { lo: -375, span: 750 });
assert.deepEqual(viewWindow(3000, 4, false, 300, 9000), { lo: 2625, span: 750 });
assert.deepEqual(viewWindow(3000, 1, false, 300, 700), { lo: 0, span: 3000 });
// Bad zoom values fall back to the whole span.
assert.equal(viewWindow(1200, 3, true, null, 0).span, 1200);
// One waterfall look button on the Digital screen when the strip is inside it.
assert.match(readFileSync('src/styles.css', 'utf8'), /\.ft8:has\(> \.wfstrip\.indigi\) \.f8head \.wflook \{ display: none; \}/);
console.log('PASS  waterfall strip view: centred on the selected frequency, zoom steps, kept over the audio');
