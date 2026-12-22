// CW decoder benchmark (not part of npm test): character error rate in noise, fading, and two stations. Run: npx tsx tests/cwbench.ts
import { CwDecoder, cwAudio } from '../src/digi/cwdecode';
const lev = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const rate = 12000;
function noiseArr(n: number, amp: number, seed: number) { const x = new Float32Array(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; x[i] = (s / 0x7fffffff * 2 - 1) * amp; } return x; }
function decode(a: Float32Array, tone = 600) { const d = new CwDecoder({ sampleRate: rate, toneHz: tone, afcHz: 250, wpm: 20 }); let out = ''; d.onText = (t) => { out += t; }; for (let i = 0; i < a.length; i += 1024) d.process(a.subarray(i, i + 1024)); return out.replace(/\s+/g, ' ').trim(); }
const msg = 'CQ POTA DE K7STY K7STY UR 599 AZ AZ NAME IVAN TU 73 QRZ';
let tot = 0;
for (const noise of [0.8, 1.2, 1.6]) {
  let err = 0, n = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const sig = cwAudio(msg, 22, 600, rate, 0, 0.5);
    const nz = noiseArr(sig.length, noise, seed * 7919);
    const a = sig.map((v, i) => v + nz[i]);
    const out = decode(a);
    err += lev(out, msg); n += msg.length;
  }
  console.log(`noise ${noise}: CER ${(100 * err / n).toFixed(1)}%`); tot += err / n;
}
// QSB: slow fading
{
  let err = 0, n = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const sig = cwAudio(msg, 22, 600, rate, 0, 0.5);
    const nz = noiseArr(sig.length, 0.15, seed * 31);
    const a = sig.map((v, i) => v * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(i / rate * 2 * Math.PI * 0.25 + seed))) + nz[i]);
    err += lev(decode(a), msg); n += msg.length;
  }
  console.log(`QSB: CER ${(100 * err / n).toFixed(1)}%`); tot += err / n;
}
// Two stations alternating: 16 wpm @600 and 30 wpm @630 Hz
{
  const overs = ['CQ CQ DE W1AW W1AW K', 'W1AW DE K7STY K7STY K', 'K7STY TNX UR 579 579 BK', 'BK TU 599 AZ 73', 'TU 73 EE'];
  const parts: Float32Array[] = []; let exp = '';
  overs.forEach((o, i) => { parts.push(i % 2 ? cwAudio(o, 30, 630, rate, 0, 0.5) : cwAudio(o, 16, 600, rate, 0, 0.5)); exp += (exp ? ' ' : '') + o; });
  const len = parts.reduce((a, p) => a + p.length, 0); const a = new Float32Array(len); let off = 0; for (const p of parts) { a.set(p, off); off += p.length; }
  const nz = noiseArr(len, 0.25, 99); for (let i = 0; i < len; i++) a[i] += nz[i];
  const out = decode(a);
  const e = lev(out, exp) / exp.length;
  console.log(`two stations: CER ${(100 * e).toFixed(1)}%  "${out}"`); tot += e;
}
console.log(`TOTAL ${(100 * tot).toFixed(1)}`);
