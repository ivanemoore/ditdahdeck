// Scroll-wheel steps (Mac review, Dec 2026): one swipe on a Mac trackpad (dozens of small events) moves a few steps,
// not one per event; a mouse notch is always one step; a pause starts afresh; sideways scrolling pans.
import assert from 'node:assert/strict';
import { isNotch, sideways, STEP_PX, WheelSteps } from '../src/wheelsteps';

// A trackpad swipe: 40 events of 3 px, 10 ms apart = 120 px → 4 steps up (not 40).
{
  const w = new WheelSteps(); let n = 0;
  for (let i = 0; i < 40; i++) n += w.step({ deltaX: 0, deltaY: -3, deltaMode: 0, timeStamp: i * 10, wheelDeltaY: 9 });
  assert.equal(n, Math.trunc(120 / STEP_PX)); console.log(`PASS  a trackpad swipe of 40 small events is ${n} steps, not 40`);
}
// A mouse: each notch one step, whatever its size (wheelDeltaY in 120s, or lines).
{
  const w = new WheelSteps();
  assert.equal(w.step({ deltaX: 0, deltaY: 100, deltaMode: 0, timeStamp: 0, wheelDeltaY: -120 }), -1);
  assert.equal(w.step({ deltaX: 0, deltaY: 4, deltaMode: 0, timeStamp: 50, wheelDeltaY: -120 }), -1);
  assert.equal(w.step({ deltaX: 0, deltaY: -3, deltaMode: 1, timeStamp: 100 }), 1);
  assert.ok(isNotch({ deltaX: 0, deltaY: 1, deltaMode: 1 }) && !isNotch({ deltaX: 0, deltaY: 1, deltaMode: 0, wheelDeltaY: -3 }));
  console.log('PASS  a mouse notch is one step');
}
// Small scrolls left over don't carry into a scroll after a pause.
{
  const w = new WheelSteps();
  assert.equal(w.step({ deltaX: 0, deltaY: -20, deltaMode: 0, timeStamp: 0 }), 0);
  assert.equal(w.step({ deltaX: 0, deltaY: -20, deltaMode: 0, timeStamp: 1000 }), 0, 'after a pause it starts again');
  assert.equal(w.step({ deltaX: 0, deltaY: -20, deltaMode: 0, timeStamp: 1010 }), 1);
  console.log('PASS  a pause starts afresh');
}
// Sideways (and Shift + wheel) for panning.
{
  assert.equal(sideways({ deltaX: 12, deltaY: 1, deltaMode: 0 }).deltaY, 12);
  assert.equal(sideways({ deltaX: 0, deltaY: 30, deltaMode: 0, shiftKey: true }).deltaY, 30);
  console.log('PASS  sideways scrolling pans');
}
console.log('All wheel step tests passed');
