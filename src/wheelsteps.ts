// Scroll-wheel steps that feel the same with a mouse and a Mac trackpad (Dec 2026 Mac review). A mouse wheel sends
// one event per notch; a trackpad sends dozens of small ones for a single swipe, then more as it glides, so one
// step per event tuned the radio or zoomed the waterfall many steps at a time. Small scrolls now add up, a step for
// every STEP_PX of scrolling, and a pause starts afresh.

/** Pixels of trackpad scrolling per step. */
export const STEP_PX = 30;
const PAUSE_MS = 250;

export interface WheelLike { deltaX: number; deltaY: number; deltaMode: number; shiftKey?: boolean; timeStamp?: number; wheelDeltaY?: number; wheelDeltaX?: number }

/** A mouse wheel's notch: whole lines or pages, or a "wheel delta" in 120s (what browsers report for a mouse). */
export const isNotch = (e: WheelLike, axis: 'x' | 'y' = 'y'): boolean => {
  if (e.deltaMode !== 0) return true;
  const w = axis === 'y' ? e.wheelDeltaY : e.wheelDeltaX;
  return typeof w === 'number' && w !== 0 && Math.abs(w) % 120 === 0;
};

/** A sideways scroll (or Shift + wheel) as an up/down one, for panning with WheelSteps. */
export const sideways = (e: WheelLike): WheelLike => ({ deltaX: 0, deltaY: e.shiftKey ? e.deltaY : e.deltaX, deltaMode: e.deltaMode, timeStamp: e.timeStamp,
  wheelDeltaY: e.shiftKey ? e.wheelDeltaY : e.wheelDeltaX });

const PX_PER = [1, 33, 400]; // deltaMode: pixels, lines, pages

/**
 * One counter per control (the frequency, a waterfall): call step() with each wheel event and act on the whole steps
 * it returns. Up (or left, with `axis: 'x'`) is positive. A mouse notch is always one step.
 */
export class WheelSteps {
  private acc = 0;
  private last = 0;
  constructor(private px = STEP_PX) {}
  step(e: WheelLike, axis: 'x' | 'y' = 'y'): number {
    const d = axis === 'y' ? e.deltaY : e.deltaX;
    if (!d) return 0;
    const now = e.timeStamp ?? performance.now();
    if (now - this.last > PAUSE_MS) this.acc = 0;
    this.last = now;
    if (isNotch(e, axis)) { this.acc = 0; return d < 0 ? 1 : -1; }
    this.acc -= d * PX_PER[e.deltaMode] / this.px;
    const n = Math.trunc(this.acc + Math.sign(this.acc) * 1e-6); // (0.1 + 0.1 + … falls just short of a whole step)
    this.acc -= n;
    return n;
  }
}
