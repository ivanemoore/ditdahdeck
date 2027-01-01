// The radio's sound card cut off over and over (K7STY's diagnostics, Jan 2027: the FT-710's USB audio ended about 2 s
// after each opening, every 3 s, while the Mac's default input was the built-in microphone; FT8 showed no waterfall).
// After three ends in a minute DitDahDeck says why and what to change; after four it stops reopening until Reopen.
// Web Audio and the devices are stand-ins.
import assert from 'node:assert/strict';

type Dev = { deviceId: string; kind: string; label: string };
const usb: Dev = { deviceId: 'usb', kind: 'audioinput', label: 'USB Audio Device (0d8c:0013)' };
const mic: Dev = { deviceId: 'mic', kind: 'audioinput', label: 'MacBook Air Microphone (Built-in)' };
let devices: Dev[] = [{ deviceId: 'default', kind: 'audioinput', label: 'Default - MacBook Air Microphone (Built-in)' }, usb, mic];
const opened: string[] = [];
const endFns: (() => void)[] = [];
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
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', mediaDevices: {
  async enumerateDevices() { return devices; },
  async getUserMedia({ audio }: { audio: { deviceId?: { exact: string } } }) {
    const d = devices.find((x) => x.deviceId === audio.deviceId?.exact) ?? usb;
    opened.push(d.label);
    const track = { label: d.label, stop() {}, getSettings: () => ({ sampleRate: 48000 }), addEventListener(ev: string, f: () => void) { if (ev === 'ended') endFns.push(f); } };
    return { getAudioTracks: () => [track], getTracks: () => [track] };
  },
  addEventListener() {}, removeEventListener() {},
} } });

const hub = await import('../src/audiohub');
const errs: string[] = [];
hub.setHubLog((m) => errs.push(m), () => undefined);
const flaps: (string | null)[] = [];
hub.onInputFlapping((m) => flaps.push(m));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The rule on its own.
const now = 1_000_000;
assert.equal(hub.inputFlapping([now - 5000, now], now, 'USB Audio Device (0d8c:0013)', 'Default - MacBook Air Microphone (Built-in)'), null, 'twice: nothing yet');
const f3 = hub.inputFlapping([now - 6000, now - 3000, now], now, 'USB Audio Device (0d8c:0013)', 'Default - MacBook Air Microphone (Built-in)')!;
assert.ok(!f3.stop && /isn't the Mac's default input \(that's MacBook Air Microphone \(Built-in\)\)/.test(f3.message) && /System Settings → Sound → Input/.test(f3.message), f3.message);
assert.equal(hub.inputFlapping([now - 90_000, now - 70_000, now], now, 'X', null), null, 'ends spread over more than a minute: not flapping');
const same = hub.inputFlapping([now - 6000, now - 4000, now - 2000, now], now, 'USB Audio Device (0d8c:0013)', 'Default - USB Audio Device (0d8c:0013)')!;
assert.ok(same.stop && /USB cable/.test(same.message) && !/default input/.test(same.message), 'the default already: the cable advice');

// In the hub: open the card, the system ends it four times.
const u = await hub.useRadioAudio('usb', () => undefined);
for (let i = 0; i < 4; i++) {
  const before = opened.length;
  endFns.at(-1)!();
  await sleep(2600); // afterInputEnded (0.5 s) + the first look (1.5 s) + reopening
  if (i < 3) assert.equal(opened.length, before + 1, `end ${i + 1}: reopened`);
  else assert.equal(opened.length, before, 'end 4: not reopened any more');
}
assert.ok(flaps.some((m) => m && /System Settings → Sound → Input/.test(m)), 'the reason was given');
assert.ok(errs.some((m) => /^Stopped reopening USB Audio Device/.test(m)), 'and it says it stopped');
// Reopen by hand clears it.
await hub.reopen(undefined, true);
assert.equal(flaps.at(-1), null);
assert.equal(opened.at(-1), usb.label);
u.release();
console.log('PASS  A sound card cut off over and over: the reason (not the default input), then no more reopening until Reopen');
process.exit(0);
