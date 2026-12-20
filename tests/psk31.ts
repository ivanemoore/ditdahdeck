// PSK31 encoder/decoder round trips.
import { encodePsk31, Psk31Decoder, varicodeTable } from '../src/digi/psk31';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const t = varicodeTable();
ok(t.length === 128 && new Set(t).size === 128 && t.every((c) => !c.includes('00') && c.startsWith('1') && c.endsWith('1')), 'varicode: 128 unique codes, no "00", start/end with 1');
ok(t[32] === '1' && t[101] === '11' && t[116] === '101', 'varicode: space, e, t');

// Seeded noise
let seed = 42;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

function trial(rate: number, txHz: number, rxHz: number, noise: number, text: string, lead = 0.37) {
  const sig = encodePsk31(text, txHz, rate, 0.5);
  const pre = Math.round(rate * lead);
  const x = new Float32Array(pre + sig.length + rate);
  x.set(sig, pre);
  for (let i = 0; i < x.length; i++) x[i] += noise * gauss();
  const d = new Psk31Decoder(rxHz, rate);
  let out = '';
  d.onChar = (c) => { out += c; };
  for (let i = 0; i < x.length; i += 2048) d.process(x.subarray(i, i + 2048));
  return { out, freq: d.freq };
}
const msg = 'CQ CQ CQ de K7STY K7STY K7STY pse k';
let r = trial(8000, 1000, 1000, 0, msg);
ok(r.out.includes(msg), `clean, 8 kHz: "${r.out.trim()}"`);
r = trial(48000, 1500, 1500, 0, msg, 0.11);
ok(r.out.includes(msg), `clean, 48 kHz: "${r.out.trim()}"`);
r = trial(44100, 800, 800, 0, 'Hello 73 = ?/.,', 0.2);
ok(r.out.includes('Hello 73 = ?/.,'), `44.1 kHz with punctuation: "${r.out.trim()}"`);
r = trial(8000, 1003, 1000, 0.3, msg);
ok(r.out.includes('K7STY K7STY') && Math.abs(r.freq - 1003) < 1.5, `3 Hz off + noise, AFC pulls in (${r.freq.toFixed(1)} Hz): "${r.out.trim()}"`);
r = trial(8000, 994, 1000, 0.2, msg);
ok(r.out.includes('K7STY K7STY') && Math.abs(r.freq - 994) < 1.5, `6 Hz low, AFC pulls in (${r.freq.toFixed(1)} Hz): "${r.out.trim()}"`);
r = trial(8000, 1000, 1000, 0.6, msg);
const errs = [...msg].filter((c, i) => r.out.indexOf(msg.slice(Math.max(0, i - 2), i + 3)) < 0).length;
ok(errs < msg.length * 0.3, `heavier noise, mostly copied: "${r.out.trim()}"`);
const silent = new Psk31Decoder(1000, 8000); let junk = '';
silent.onChar = (c) => { junk += c; };
const nz = new Float32Array(8000 * 10); for (let i = 0; i < nz.length; i++) nz[i] = 0.5 * gauss();
silent.process(nz);
ok(junk.length < 15, `squelch keeps noise quiet (${junk.length} chars)`);

console.log(failed ? `\n${failed} FAILED` : '\nAll PSK31 tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
