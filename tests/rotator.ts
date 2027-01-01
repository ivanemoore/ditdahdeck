// Rotator control (Jan 2027): rotctld and GS-232 over a fake link, bearings from my grid, parsing.
import assert from 'node:assert/strict';
import { azGap, beamTo, Gs232Rotator, gs232Turn, longPath, normAz, parseGs232, RotctldRotator } from '../src/rotator';
import { SimRotctld } from '../src/transport/sim-rotator';
import type { Transport } from '../src/radio/types';
import { publicSettings } from '../src/sync/state';

assert.equal(normAz(-10), 350); assert.equal(normAz(360), 0); assert.equal(normAz(725.4), 5);
assert.equal(longPath(45), 225); assert.equal(longPath(300), 120);
// DM43 (Arizona) to JN58 (Munich) is about 30° short path (great circle over the pole).
const eu = beamTo('DM43cf', 'JN58td')!;
assert.ok(eu > 20 && eu < 40, `DM43 → JN58 short path ${eu}°`);
assert.equal(beamTo('DM43cf', 'JN58td', true), longPath(eu));
assert.equal(beamTo('', 'JN58'), null, 'no grid, no bearing');
assert.equal(parseGs232('AZ=123'), 123); assert.equal(parseGs232('+0270'), 270); assert.equal(parseGs232('AZ=045  EL=000'), 45); assert.equal(parseGs232('?>'), null);
assert.equal(gs232Turn(5), 'M005'); assert.equal(gs232Turn(360), 'M000');

// rotctld against the simulator.
{
  const sim = new SimRotctld(); await sim.open();
  const r = new RotctldRotator(sim);
  assert.equal(await r.azimuth(), 0);
  await r.turnTo(12);
  await new Promise((res) => setTimeout(res, 2200));
  assert.equal(await r.azimuth(), 12, 'turned to 12°');
  await r.turnTo(90); await new Promise((res) => setTimeout(res, 600)); await r.stop();
  const stoppedAt = await r.azimuth();
  await new Promise((res) => setTimeout(res, 1100));
  assert.equal(await r.azimuth(), stoppedAt, 'Stop holds the heading');
  await r.close();
}
// GS-232: the commands it sends and the heading it reads.
{
  const sent: string[] = [];
  const t: Transport = { label: 'fake', onData: null, onClose: null, async open() { /* */ }, async close() { /* */ },
    async write(d) { const s = new TextDecoder().decode(d); sent.push(s); if (s === 'C\r') setTimeout(() => t.onData?.(new TextEncoder().encode('AZ=271\r\n')), 5); } };
  const g = new Gs232Rotator(t);
  assert.equal(await g.azimuth(), 271);
  await g.turnTo(33); await g.stop();
  assert.deepEqual(sent, ['C\r', 'M033\r', 'S\r']);
}
// Review (Jan 2027): "turning to 0°" stayed up at 359°; the rotator (and QSO recordings) synced to other devices.
assert.equal(azGap(359, 0), 1); assert.equal(azGap(10, 350), 20); assert.equal(azGap(90, 270), 180); assert.equal(azGap(361, 1), 0);
{
  const pub = publicSettings({ myCall: 'N0CALL', rotator: { kind: 'rotctld', host: 'shack-pi', port: 4533 }, qsoAudio: { on: true, seconds: 60, maxMb: 250 }, thunder: { on: true, always: false } });
  assert.ok(!('rotator' in pub) && !('qsoAudio' in pub), 'rotator and recordings stay on this device');
  assert.ok('thunder' in pub && 'myCall' in pub);
}
console.log('PASS  rotator: rotctld and GS-232 commands, headings, short and long path from my grid');
