import { wsprAudio, wsprSymbols } from '../src/digi/wspr';
import { decodeWspr, toBaseband } from '../src/digi/wsprdec';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function cycle(rate: number, sigs: { call: string; grid: string; dbm: number; hz: number; amp: number }[], noise: number) {
  const x = new Float32Array(rate * 116);
  for (const s of sigs) {
    const a = wsprAudio(wsprSymbols(s.call, s.grid, s.dbm), s.hz, rate, s.amp);
    for (let i = 0; i < a.length && rate + i < x.length; i++) x[rate + i] += a[i]; // starts 1 s in, like a real transmission
  }
  for (let i = 0; i < x.length; i++) x[i] += noise * gauss();
  return x;
}
let t = Date.now();
let bb = toBaseband(cycle(12000, [{ call: 'K7STY', grid: 'DM43', dbm: 37, hz: 1520, amp: 0.05 }], 0.1), 12000);
let out = decodeWspr(bb.i, bb.q, 14095600);
ok(out.length === 1 && out[0].call === 'K7STY' && out[0].grid === 'DM43' && out[0].dbm === 37, `decodes K7STY DM43 37: ${JSON.stringify(out)} (${Date.now() - t} ms)`);
ok(out.length === 1 && Math.abs(out[0].freqHz - 14097120) <= 2, 'frequency');
t = Date.now();
bb = toBaseband(cycle(48000, [{ call: 'W1AW', grid: 'FN31', dbm: 30, hz: 1450, amp: 0.02 }, { call: 'G4ABC', grid: 'IO91', dbm: 23, hz: 1570, amp: 0.03 }], 0.1), 48000);
out = decodeWspr(bb.i, bb.q, 0);
ok(out.some((s) => s.call === 'W1AW' && s.grid === 'FN31') && out.some((s) => s.call === 'G4ABC'), `two signals at 48 kHz: ${out.map((s) => `${s.call} ${s.snr} dB`).join(', ')} (${Date.now() - t} ms)`);
const w = out.find((s) => s.call === 'W1AW');
ok(!!w && w.snr <= -4 && w.snr >= -10, `SNR close to the true -7 dB (${w?.snr} dB)`);
bb = toBaseband(cycle(12000, [], 0.1), 12000);
ok(decodeWspr(bb.i, bb.q).length === 0, 'noise only: nothing');
console.log(failed ? `${failed} FAILED` : 'All WSPR decoder tests passed');
process.exit(failed ? 1 : 0);
