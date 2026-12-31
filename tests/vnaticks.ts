// The NanoVNA SWR chart's frequency labels fit the chart (Android review, Dec 2026): on a phone six labels ran into
// each other at the right-hand end ("14.39214.500").
import assert from 'node:assert/strict';
const { vnaTicks } = await import('../src/ui/vnaui');
assert.equal(vnaTicks(700, 36), 6, 'a wide window: six gaps, as before');
assert.ok(vnaTicks(258, 36) <= 5, 'a phone: fewer');
for (const w of [150, 258, 320, 500]) { const n = vnaTicks(w, 36); assert.ok(w / n >= 36 * 1.7, `${w} px: ${n} gaps leave room between labels`); }
assert.equal(vnaTicks(60, 36), 2, 'never fewer than the two ends and the middle');
console.log('PASS  NanoVNA chart: frequency labels have room on a phone');
