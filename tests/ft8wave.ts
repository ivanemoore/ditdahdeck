// FT8/FT4 transmit audio at 12 kHz (desktop) and 48 kHz (Android): full length, and it decodes.
import { txWave } from '../src/ft8/engine';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const L = await import('@e04/ft8ts');
for (const rate of [12000, 48000]) {
  const w8 = txWave(L, 'FT8', 'CQ N0XYZ DM43', rate, 1500);
  ok(Math.abs(w8.length / rate - 12.64) < 0.01, `FT8 at ${rate} Hz lasts 12.64 s (got ${(w8.length / rate).toFixed(2)} s)`);
  const w4 = txWave(L, 'FT4', 'CQ N0XYZ DM43', rate, 1500);
  ok(Math.abs(w4.length / rate - 5.04) < 0.01, `FT4 at ${rate} Hz lasts 5.04 s (got ${(w4.length / rate).toFixed(2)} s)`);
  const buf = new Float32Array(rate * 15); buf.set(w8, rate / 2);
  const got = L.decodeFT8(buf, { sampleRate: rate }).map((d) => d.msg);
  ok(got.includes('CQ N0XYZ DM43'), `FT8 made at ${rate} Hz decodes`);
}
{ // Q65's wide spacings fit under 3 kHz: the transmit frequency moves down when it has to.
  const { q65TxHz } = await import('../src/ft8/engine');
  ok(q65TxHz(1500, 30, 0) === 1500, 'Q65-30A at 1500 Hz is fine as it is');
  const hz = q65TxHz(1500, 15, 2), width = 65 * (12000 / 1800) * 4;
  ok(hz + width <= 2950 && hz >= 200, `Q65-15C moved down to fit (${hz} Hz + ${width} Hz)`);
}
console.log(failed ? `\n${failed} FAILED` : '\nAll FT8 transmit audio tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
