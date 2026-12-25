// The JS spectrum analyser used with native audio on Android behaves like Web Audio's AnalyserNode.
import assert from 'node:assert/strict';
import { JsAnalyser } from '../src/analyser';

let fails = 0;
const t = (n: string, f: () => void) => { try { f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const rate = 48000;
const sine = (hz: number, n: number, amp = 1) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));

t('a tone peaks in its bin', () => {
  const a = new JsAnalyser(8192, 0);
  a.push(sine(1500, 8192));
  const s = new Float32Array(a.frequencyBinCount);
  a.getFloatFrequencyData(s);
  let best = 0; for (let i = 1; i < s.length; i++) if (s[i] > s[best]) best = i;
  assert.ok(Math.abs(best * (rate / 8192) - 1500) < rate / 8192, `peak at ${best * rate / 8192} Hz`);
});
t('a full-scale tone reads about -13.6 dB (the Web Audio scale, Blackman window)', () => {
  const a = new JsAnalyser(2048, 0);
  a.push(sine(3000, 2048));   // 3000 Hz lands exactly on bin 128
  const s = new Float32Array(1024); a.getFloatFrequencyData(s);
  // |X|/N for a unit sine is 0.5 × the window's mean (0.42) = 0.21 → about -13.6 dB.
  assert.ok(s[128] > -16 && s[128] < -11, `${s[128].toFixed(1)} dB`);
});
t('half amplitude is 6 dB lower', () => {
  const a = new JsAnalyser(2048, 0), b = new JsAnalyser(2048, 0);
  a.push(sine(3000, 2048)); b.push(sine(3000, 2048, 0.5));
  const sa = new Float32Array(1024), sb = new Float32Array(1024); a.getFloatFrequencyData(sa); b.getFloatFrequencyData(sb);
  assert.ok(Math.abs(sa[128] - sb[128] - 6.02) < 0.1);
});
t('silence is -Infinity; smoothing carries the last level', () => {
  const a = new JsAnalyser(1024, 0.5);
  const s = new Float32Array(512); a.getFloatFrequencyData(s);
  assert.equal(s[10], -Infinity);
  a.push(sine(1500, 1024)); a.getFloatFrequencyData(s); const first = s[32];
  a.push(new Float32Array(1024)); a.getFloatFrequencyData(s);
  assert.ok(Math.abs(s[32] - (first - 6.02)) < 0.2, 'half the magnitude after one silent frame');
});
t('disconnect tells the owner', () => {
  let gone = false; const a = new JsAnalyser(256); a.onDisconnect = () => { gone = true; }; a.disconnect(); assert.ok(gone);
});
if (fails) process.exit(1);
