// The radio audio never quietly listens to a computer's own microphone (FUTURE.md open bug, Dec 2026: the waterfall
// sometimes showed the Mac's microphone at start-up, and the diagnostics listed "Audio input ended by the system:
// MacBook Air Microphone"). With no input chosen: the radio's sound card if it's there (also when the names only show
// once an input is open); if only the microphone is there, nothing is heard until the radio's card appears, and then
// it switches by itself. A microphone picked on purpose is still used. Web Audio and the devices are stand-ins.
import assert from 'node:assert/strict';

type Dev = { deviceId: string; kind: string; label: string };
let devices: Dev[] = [];
let permitted = false;      // before the first input is opened, browsers hide the names
const opened: string[] = [];
const listeners = new Set<() => void>();
const mic: Dev = { deviceId: 'mic', kind: 'audioinput', label: 'MacBook Air Microphone (Built-in)' };
const usb: Dev = { deviceId: 'usb', kind: 'audioinput', label: 'USB Audio CODEC' };
const node = () => ({ connect(n: unknown) { return n; }, disconnect() {} });
class FakeCtx {
  sampleRate = 48000; state = 'running'; destination = {}; sinkId = { type: 'none' };
  createMediaStreamSource() { return node(); }
  createGain() { return { ...node(), gain: { value: 1 } }; }
  createScriptProcessor() { return { ...node(), onaudioprocess: null as unknown }; }
  createAnalyser() { return { ...node(), fftSize: 0, smoothingTimeConstant: 0 }; }
  async resume() {} async close() {}
}
const g = globalThis as Record<string, unknown>;
g.window = globalThis;
g.AudioContext = FakeCtx;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
  async enumerateDevices() { return devices.map((d) => (permitted ? d : { ...d, label: '', deviceId: '' })); },
  async getUserMedia({ audio }: { audio: { deviceId?: { exact: string } } }) {
    permitted = true;
    const want = audio.deviceId?.exact;
    const d = want ? devices.find((x) => x.deviceId === want) : devices.find((x) => x.deviceId === 'default-is') ?? devices[0];
    if (!d) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
    opened.push(d.label);
    const track = { label: d.label, stopped: false, stop() { this.stopped = true; }, getSettings: () => ({ sampleRate: 48000 }), addEventListener() {} };
    return { getAudioTracks: () => [track], getTracks: () => [track] };
  },
  addEventListener(_: string, f: () => void) { listeners.add(f); },
  removeEventListener(_: string, f: () => void) { listeners.delete(f); },
} } });

const hub = await import('../src/audiohub');
const logs: string[] = [], errs: string[] = [];
hub.setHubLog((m) => { logs.push(m); errs.push(m); }, (m) => logs.push(m));
let fails = 0;
const t = async (n: string, f: () => Promise<void>) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const reset = () => { opened.length = 0; logs.length = 0; errs.length = 0; };

await t('default is the microphone, the radio\'s card is plugged in → the card', async () => {
  devices = [mic, usb]; permitted = true; reset();
  const u = await hub.useRadioAudio('', null);
  assert.equal(u.deviceId, 'usb'); assert.deepEqual(opened, ['USB Audio CODEC']);
  u.release();
});
await t('names hidden until an input is open → opens the default, sees the card, moves to it', async () => {
  devices = [mic, usb]; permitted = false; reset();
  const u = await hub.useRadioAudio('', null);
  assert.equal(u.deviceId, 'usb'); assert.deepEqual(opened, ['MacBook Air Microphone (Built-in)', 'USB Audio CODEC']);
  u.release();
});
await t('only the microphone → nothing heard, then the radio\'s card appears and it switches by itself', async () => {
  devices = [mic]; permitted = true; reset();
  const heard: number[] = [];
  const u = await hub.useRadioAudio('', (d) => heard.push(d.length));
  assert.equal(u.deviceId, '');
  assert.ok(logs.some((l) => /isn't connected, so nothing is listening/.test(l)), logs.join(' | '));
  // Starting with the radio off is normal: an info note, not an error in Diagnostics.
  assert.ok(!errs.some((l) => /isn't connected/.test(l)), errs.join(' | '));
  assert.equal(hub.hubState().open, true);
  devices = [mic, usb];
  for (const f of [...listeners]) f();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(u.deviceId, 'usb');
  assert.ok(logs.some((l) => /Radio audio found: listening on USB Audio CODEC/.test(l)), logs.join(' | '));
  u.release();
});
await t('a microphone chosen on purpose is used', async () => {
  devices = [mic, usb]; permitted = true; reset();
  const u = await hub.useRadioAudio('mic', null);
  assert.equal(u.deviceId, 'mic'); assert.deepEqual(opened, ['MacBook Air Microphone (Built-in)']);
  u.release();
});

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('All microphone-fallback checks passed');
process.exit(0);
