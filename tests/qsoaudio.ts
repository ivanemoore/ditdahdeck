// QSO recordings (Jan 2027): the ring buffer keeps the last seconds at 8 kHz, the WAV file is right, and the oldest
// recordings go first past the size limit.
import assert from 'node:assert/strict';
import { AudioRing, overLimit, RECORDED_MODES, RING_RATE, wavFile } from '../src/qsoaudio';

{
  const r = new AudioRing(2);
  // 3 s of 48 kHz audio, each second a different level: only the last 2 s stay, resampled to 8 kHz.
  for (const level of [0.1, 0.2, 0.3]) r.push(new Float32Array(48000).fill(level), 48000);
  assert.equal(r.heldSeconds, 2);
  const s = r.take(10);
  assert.equal(s.length, 2 * RING_RATE, 'take() gives what is held');
  assert.ok(Math.abs(s[0] - 0.2 * 32767) < 2 && Math.abs(s[s.length - 1] - 0.3 * 32767) < 2, 'oldest first, the first second dropped');
  assert.equal(r.take(1).length, RING_RATE);
  r.push(new Float32Array(441).fill(2), 44100);
  assert.equal(r.take(0.005).at(-1), 32767, 'clipped, at 44.1 kHz too');
}
{
  const w = wavFile(new Int16Array([0, 1000, -1000]));
  const v = new DataView(w.buffer);
  assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF'); assert.equal(String.fromCharCode(...w.slice(8, 12)), 'WAVE');
  assert.equal(v.getUint32(24, true), 8000); assert.equal(v.getUint16(34, true), 16); assert.equal(v.getUint32(40, true), 6);
  assert.equal(v.getInt16(46, true), 1000); assert.equal(w.length, 50);
}
{
  const list = [{ id: 'a', at: '2027-01-01T01:00:00Z', bytes: 400 }, { id: 'b', at: '2027-01-01T00:00:00Z', bytes: 400 }, { id: 'c', at: '2027-01-01T02:00:00Z', bytes: 400 }];
  assert.deepEqual(overLimit(list, 1000).map((e) => e.id), ['b'], 'the oldest goes');
  assert.deepEqual(overLimit(list, 1000, 500).map((e) => e.id), ['b', 'a'], 'room for the new one');
  assert.deepEqual(overLimit(list, 5000), []);
}
assert.ok(RECORDED_MODES.has('SSB') && RECORDED_MODES.has('CW') && !RECORDED_MODES.has('FT8'));
console.log('PASS  QSO recordings: last seconds at 8 kHz, WAV header, oldest trimmed first');
