// Tune at low power puts the power back only when the tune has surely finished and the radio answers (K7STY, Jan
// 2027: the power went back to 100 W one second into a tune, and the radio then didn't answer for two minutes).
// A stand-in radio; no real radio is touched.
import assert from 'node:assert/strict';
import { defaultRigAuto, initRigAuto } from '../src/rigauto';

function fakeRadio(opts: { txMs: number; answers: boolean; tuneThrows?: boolean }) {
  const powers: number[] = [];
  const r = {
    caps: { hasTuner: true, minPowerW: 5, maxPowerW: 100 },
    state: { powerW: 100, tx: false } as { powerW: number; tx: boolean },
    async setPower(w: number) { powers.push(w); r.state.powerW = w; },
    async readPower() { if (!opts.answers) return new Promise<void>(() => undefined); },
    async tune() {
      if (opts.tuneThrows) throw new Error('write failed');
      setTimeout(() => { r.state.tx = true; }, 100);
      setTimeout(() => { r.state.tx = false; }, 100 + opts.txMs);
    },
  };
  return { r, powers };
}
async function run(opts: Parameters<typeof fakeRadio>[0]) {
  const { r, powers } = fakeRadio(opts);
  const flashes: string[] = [], logs: string[] = [];
  const settings = { rig: 'ft710', rigAuto: { ...defaultRigAuto(), tuneLow: true } };
  const ra = initRigAuto({ settings: () => settings as never, save: () => undefined, radio: () => r as never, st: () => ({ connected: true, tx: r.state.tx, model: 'FT-710', freqHz: 14_074_000 }) as never,
    opMode: () => 'FT8', flash: (m) => flashes.push(m), log: (_d, t) => logs.push(t) });
  await ra.tune('test');
  return { powers, flashes, logs };
}

const normal = await run({ txMs: 2500, answers: true });
assert.deepEqual(normal.powers, [5, 100], 'a tune that finishes and a radio that answers: 5 W, then 100 W back');
assert.equal(normal.flashes.length, 0);

const silent = await run({ txMs: 800, answers: false });
assert.deepEqual(silent.powers, [5], 'the radio stops answering: the power stays at 5 W');
assert.ok(/didn't answer afterwards, so the power stays at 5 W.*it was 100 W/.test(silent.flashes.join(' ')), silent.flashes.join(' | '));

const failed = await run({ txMs: 0, answers: true, tuneThrows: true });
assert.deepEqual(failed.powers, [5], 'the tune command fails: the power stays at 5 W');
assert.ok(/didn't start properly/.test(failed.flashes.join(' ')));
console.log('PASS  Tune at low power: the power goes back only after the tune finished and the radio answers');
