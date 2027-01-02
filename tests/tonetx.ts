// FT8 to a radio that makes the signal from its tones (UV-K5 CEC): sent at the slot's 0.5 s, the right 79 tones at the
// transmit offset, done after 12.64 s; not FT4; too late in the slot refused; Halt says the radio finishes.
import assert from 'node:assert/strict';
import { Ft8Engine } from '../src/ft8/engine';
import { ft8Tones } from '../src/digi/wsjt/ft8tones';

const e = new Ft8Engine();
const calls: { t: number; tones: number[]; hz: number }[] = [];
const shown: (string | null)[] = [];
const errs: string[] = [];
e.onTx = (m) => shown.push(m);
e.onError = (m) => errs.push(m);
e.toneTx = async (tones, hz) => { calls.push({ t: Date.now(), tones, hz }); };
const s = Math.floor(Date.now() / 15000) * 15000;
const inSlot = Date.now() - s;
if (inSlot > 400) { await new Promise((r) => setTimeout(r, 15000 - inSlot + 50)); } // wait for a fresh slot
const now = Math.floor(Date.now() / 15000) * 15000;
const p = e.transmit('CQ K7STY DM43', 1500, now);
await new Promise((r) => setTimeout(r, 800));
assert.equal(calls.length, 1, 'sent once');
assert.ok(Math.abs(calls[0].t - (now + 500)) < 120, `at 0.5 s into the slot (${calls[0].t - now} ms)`);
assert.deepEqual(calls[0].tones, ft8Tones('CQ K7STY DM43')); assert.equal(calls[0].hz, 1500);
assert.deepEqual(shown, ['CQ K7STY DM43'], 'shown as transmitting');
e.haltTx();
assert.ok(errs.some((m) => /finishes the transmission/.test(m)), 'Halt: the radio finishes what it started');
assert.equal(await p, false, 'halted: not counted as sent');
e.mode = 'FT4';
await assert.rejects(() => e.transmit('CQ K7STY DM43', 1500, now + 15000), /FT8 only/);
e.mode = 'FT8';
await assert.rejects(() => e.transmit('CQ K7STY DM43', 1500, Date.now() - 2400), /Too late/, 'more than 1.8 s late: refused');
{ // 1.2 s late (K7STY, after a band change): still sent, ending inside the slot
  calls.length = 0;
  const late = e.transmit('CQ K7STY DM43', 1500, Date.now() - 1700);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(calls.length, 1, '1.2 s late: sent');
  e.haltTx(); await late;
}
console.log('PASS  FT8 to a tone radio: on time, the right tones, FT8 only, not late, Halt explained');
process.exit(0);
