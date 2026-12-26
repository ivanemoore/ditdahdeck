import { baudotCodes, encodeRtty, RttyDecoder } from '../src/digi/rtty';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function run(text: string, txHz: number, rxHz: number, rate: number, noise: number, opts = {}) {
  const sig = encodeRtty(text, txHz, rate, opts, 0.5);
  const x = new Float32Array(sig.length + rate);
  for (let i = 0; i < x.length; i++) x[i] = (i < sig.length ? sig[i] : 0) + noise * gauss();
  const d = new RttyDecoder(rxHz, rate, opts);
  let out = '';
  d.onChar = (c) => { out += c; };
  for (let i = 0; i < x.length; i += 2048) d.process(x.subarray(i, i + 2048));
  return out.replace(/\s+/g, ' ').trim();
}
ok(baudotCodes('A1').join(',') === '31,31,3,27,23', 'Baudot with FIGS shift');
const msg = 'CQ CQ DE K7STY K7STY 599 AZ PSE K';
let o = run(msg, 1500, 1500, 48000, 0.05);
ok(o.includes(msg), `clean: "${o}"`);
o = run(msg, 1508, 1500, 44100, 0.3);
ok(o.includes('K7STY 599 AZ'), `8 Hz off, noisy, 44.1 kHz: "${o}"`);
o = run('RYRYRY THE QUICK BROWN FOX 1234567890', 1000, 1000, 8000, 0.1, { reverse: true });
ok(o.includes('THE QUICK BROWN FOX 1234567890'), `reverse: "${o}"`);
for (const [rate, amp] of [[8000, 0.3], [48000, 0.05], [48000, 1]]) {
  const silent = new RttyDecoder(1500, rate); let junk = '';
  silent.onChar = (c) => { junk += c; };
  const nz = new Float32Array(rate * 30); for (let i = 0; i < nz.length; i++) nz[i] = amp * gauss();
  for (let i = 0; i < nz.length; i += 2048) silent.process(nz.subarray(i, i + 2048));
  ok(junk.trim().length === 0, `30 s of band noise prints nothing at ${rate} Hz, level ${amp} ("${junk.trim()}")`);
}
// Weak but readable: about 10 dB in the tones' bandwidth.
o = run(msg, 1500, 1500, 12000, 0.45);
ok(o.includes('K7STY 599 AZ'), `weak signal still prints: "${o}"`);
console.log(failed ? `${failed} FAILED` : 'All RTTY tests passed');
process.exit(failed ? 1 : 0);
