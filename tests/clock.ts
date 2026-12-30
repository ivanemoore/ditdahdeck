// Clock check: the window of possible clock error from whole-second Date headers.
import assert from 'node:assert/strict';
import { clockFromSamples, clockIsOff, describeOffset, measureClock } from '../src/clock';

const D = (ms: number) => new Date(Math.floor(ms / 1000) * 1000).toUTCString();
// The device is 3.4 s behind the server; replies take 80 ms each way.
const offset = 3400;
const sample = (t0: number) => ({ t0, t1: t0 + 160, date: D(t0 + 80 + offset) });
const r = clockFromSamples([0, 260, 520, 780].map((k) => sample(1_700_000_000_000 + k)))!;
assert.ok(r.lo <= offset && offset <= r.hi, `window holds the real error (${r.lo}..${r.hi})`);
assert.ok(r.hi - r.lo < 1000, `four samples narrow the window below a second (${r.hi - r.lo} ms)`);
assert.ok(clockIsOff(r) && /behind/.test(describeOffset(r)));
// A right clock isn't flagged.
const ok = clockFromSamples([0, 260, 520, 780].map((k) => ({ t0: 1_700_000_000_000 + k, t1: 1_700_000_000_160 + k, date: D(1_700_000_000_080 + k + 150) })))!;
assert.ok(!clockIsOff(ok), `150 ms off is fine (${ok.lo}..${ok.hi})`);
// Ahead of the server.
const ahead = clockFromSamples([0, 260, 520, 780].map((k) => ({ t0: 1_700_000_000_000 + k, t1: 1_700_000_000_100 + k, date: D(1_700_000_000_050 + k - 2500) })))!;
assert.ok(clockIsOff(ahead) && /ahead/.test(describeOffset(ahead)));
// No usable replies.
assert.equal(clockFromSamples([{ t0: 1, t1: 2, date: 'nonsense' }]), null);
// measureClock with a fake clock and server.
let fake = 1_700_000_000_000;
const res = await measureClock(async () => { fake += 50; const d = D(fake + 2000); fake += 50; return d; }, 4, 0, () => fake);
assert.ok(res && res.lo <= 2000 && 2000 <= res.hi, 'measureClock');
console.log('PASS  clock check: works out the clock error from whole-second Date headers, warns past a second');
