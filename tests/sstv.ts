// SSTV receive (src/digi/sstv.ts): every mode comes out right from our own audio (in noise, a sound card 0.08% fast,
// the sender 40 Hz off); a picture made by another program (PySSTV) comes out right; noise alone starts no picture;
// Stop keeps what has arrived.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeSstv, SstvDecoder, sstvMode, SSTV_MODES, type SstvPicture } from '../src/digi/sstv';

const W = 320, H = 256, img = new Uint8ClampedArray(W * H * 4);
const bars = (x: number, y: number, w: number, h: number) => {
  const bar = Math.floor((x * 8) / w);
  if (y > h * 0.78) { const g = Math.floor((x * 255) / w); return [g, g, g]; }
  return [bar & 1 ? 230 : 20, bar & 2 ? 220 : 30, bar & 4 ? 210 : 40];
};
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = bars(x, y, W, H); img.set([r, g, b, 255], (y * W + x) * 4); }
/** RMS error against the bars, away from the bar edges. */
const rms = (p: SstvPicture) => {
  let e = 0, n = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const fx = (x * 8) / p.w; if (Math.abs(fx - Math.round(fx)) < 0.15) continue;
    if (Math.abs(y / p.h - 0.78) < 0.02) continue;
    const want = bars(x, y, p.w, p.h);
    for (let c = 0; c < 3; c++) { const d = p.rgba[(y * p.w + x) * 4 + c] - want[c]; e += d * d; n++; }
  }
  return Math.sqrt(e / n);
};
let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const run = (x: Float32Array, rate: number, block = 4096) => {
  const d = new SstvDecoder(rate); const got: { p: SstvPicture; complete: boolean }[] = []; let started = 0;
  d.onStart = () => { started++; }; d.onDone = (p, complete) => got.push({ p, complete });
  for (let i = 0; i < x.length; i += block) d.process(x.subarray(i, i + block));
  return { d, got, started };
};

const rate = 48000;
for (const m of SSTV_MODES) {
  const a = encodeSstv(m, img, W, H, rate * 1.0008, 40);
  const x = new Float32Array(a.length + rate);
  for (let i = 0; i < x.length; i++) x[i] = (a[i - rate / 2] ?? 0) * 0.3 + (rnd() - 0.5) * 0.4;
  const { got, d } = run(x, rate);
  assert.equal(got.length, 1, `${m.name}: one picture`);
  assert.equal(got[0].p.mode.name, m.name, `${m.name}: the mode read from the VIS`);
  assert.ok(got[0].complete && got[0].p.rows === m.h, `${m.name}: all ${m.h} lines`);
  const e = rms(got[0].p);
  assert.ok(e < 28, `${m.name}: the picture is right (rms ${e.toFixed(1)})`);
  assert.ok(Math.abs(d.off - 40) < 8, `${m.name}: the 40 Hz offset is read off the header (${d.off.toFixed(1)})`);
}

{ // PySSTV's Robot 36, 8 kHz 8-bit
  const b = readFileSync(new URL('./fixtures/sstv-pysstv-robot36.wav', import.meta.url));
  const r = b.readUInt32LE(24), x = new Float32Array(b.length - 44 + r);
  for (let i = 44; i < b.length; i++) x[i - 44] = (b[i] - 128) / 128;
  const { got } = run(x, r, 1000);
  assert.equal(got.length, 1, 'PySSTV Robot 36: decoded');
  assert.equal(got[0].p.mode.name, 'Robot 36');
  const e = rms(got[0].p);
  assert.ok(e < 20, `PySSTV Robot 36: the picture is right (rms ${e.toFixed(1)})`);
}

{ // noise alone: no picture starts
  const x = new Float32Array(rate * 60); for (let i = 0; i < x.length; i++) x[i] = rnd() - 0.5;
  assert.equal(run(x, rate).started, 0, 'noise starts no picture');
}

{ // Stop halfway: the half that came is kept
  const m = sstvMode('Robot 36')!, a = encodeSstv(m, img, W, H, rate);
  const d = new SstvDecoder(rate); let got: SstvPicture | null = null, complete = true;
  d.onDone = (p, c) => { got = p; complete = c; };
  d.process(a.subarray(0, Math.floor(a.length / 2)));
  assert.ok(d.mode, 'receiving');
  d.stop();
  assert.ok(got && !complete && (got as SstvPicture).rows > 100 && (got as SstvPicture).rows < 140, `Stop keeps the lines so far (${got && (got as SstvPicture).rows})`);
  assert.equal(d.mode, null, 'and waits for the next picture');
}
{ // after a long picture the buffers shrink back (a phone shouldn't keep tens of MB)
  const m = sstvMode('Martin 2')!, a = encodeSstv(m, img, W, H, rate), x = new Float32Array(a.length + rate * 3);
  x.set(a, rate / 2);
  const { d, got } = run(x, rate);
  assert.equal(got.length, 1);
  assert.ok(d.held <= 1 << 15, `buffers given back after the picture (${d.held} samples held)`);
}
console.log('PASS  SSTV: 8 modes decode (noise, clock and frequency error); PySSTV Robot 36; noise quiet; Stop keeps the rows');
