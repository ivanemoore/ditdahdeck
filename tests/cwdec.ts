import { CwDecoder, cwAudio } from '../src/digi/cwdecode';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const run = (text: string, wpm: number, tone: number, noise: number, o: { start?: number; afc?: number; startWpm?: number } = {}) => {
  const rate = 12000;
  const d = new CwDecoder({ sampleRate: rate, toneHz: o.start ?? tone, afcHz: o.afc ?? 250, wpm: o.startWpm ?? 20 });
  let out = '';
  d.onText = (t) => { out += t; };
  const a = cwAudio(text, wpm, tone, rate, noise);
  for (let i = 0; i < a.length; i += 1024) d.process(a.subarray(i, i + 1024));
  return { out: out.trim(), d };
};
const msg = 'CQ CQ POTA DE K7STY K7STY K';
let r = run(msg, 20, 600, 0.02); ok(r.out === msg, `20 wpm clean: "${r.out}"`);
r = run(msg, 30, 700, 0.05, { start: 600 }); ok(r.out.endsWith('DE K7STY K7STY K') && Math.abs(r.d.tone - 700) < 15, `30 wpm, tone 100 Hz off found by AFC: "${r.out}" @${Math.round(r.d.tone)} Hz`);
r = run('TEST DE W1AW 599 AZ', 13, 650, 0.15, { start: 600, startWpm: 25 }); ok(r.out.includes('W1AW 599 AZ'), `13 wpm noisy, speed adapts: "${r.out}" (${r.d.wpm} wpm, ${Math.round(r.d.snrDb)} dB)`);
r = run('VVV VVV DE K7STY K7STY', 40, 600, 0.05); ok(r.out.endsWith('DE K7STY K7STY'), `40 wpm: "${r.out}" (${r.d.wpm} wpm)`);
r = run('CQ CQ DE N0CALL N0CALL K', 22, 600, 0.3); ok(r.out.includes('N0CALL N0CALL K'), `weak signal: "${r.out}" (${Math.round(r.d.snrDb)} dB)`);
r = run('5NN TU', 25, 600, 0.6); ok(r.out.length <= 8, `deep noise doesn't spew text: "${r.out}"`);
{
  // Through a 500 Hz CW filter with band-limited noise, 48 kHz audio (like the FT-710's USB audio).
  const rate = 48000;
  const bp = (x: Float32Array) => { const w = (2 * Math.PI * 600) / rate, al = Math.sin(w) / 2.8, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al; const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (al * x[i] - al * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const msg2 = 'CQ CQ POTA DE K7STY K7STY K CQ CQ POTA DE K7STY K7STY K';
  const sig = cwAudio(msg2, 22, 640, rate, 0, 0.04);
  let n = new Float32Array(sig.length); let seed = 7; for (let i = 0; i < n.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; n[i] = (seed / 0x7fffffff * 2 - 1) * 0.3; }
  for (let k = 0; k < 4; k++) n = bp(n);
  const a = sig.map((v, i) => v + n[i]);
  const d = new CwDecoder({ sampleRate: rate, toneHz: 600, afcHz: 250, wpm: 20 });
  let out = ''; d.onText = (t) => { out += t; };
  for (let i = 0; i < a.length; i += 2048) d.process(a.subarray(i, i + 2048));
  ok(out.trim().endsWith('CQ CQ POTA DE K7STY K7STY K'), `filtered noise, 13 dB: "${out.trim()}"`);
}
{
  // Fading (QSB): 12 dB swings every 4 seconds.
  const rate = 12000, m = 'CQ POTA DE K7STY K7STY UR 599 AZ AZ NAME IVAN TU 73 QRZ';
  let sd = 31; const a = cwAudio(m, 22, 600, rate, 0, 0.5).map((v, i) => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return v * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(i / rate * 2 * Math.PI * 0.25 + 1))) + (sd / 0x7fffffff * 2 - 1) * 0.15; });
  const d = new CwDecoder({ sampleRate: rate, toneHz: 600, afcHz: 250, wpm: 20 }); let out = ''; d.onText = (t) => { out += t; };
  for (let i = 0; i < a.length; i += 1024) d.process(a.subarray(i, i + 1024));
  ok(out.replace(/\s+/g, ' ').trim() === m, `fading signal: "${out.trim()}"`);
}
{
  // Two stations at different speeds and tones, taking turns.
  const rate = 12000, overs = ['CQ CQ DE W1AW W1AW K', 'W1AW DE K7STY K7STY K', 'K7STY TNX UR 579 579 BK', 'BK TU 599 AZ 73', 'TU 73 EE'];
  const parts = overs.map((o, i) => (i % 2 ? cwAudio(o, 30, 630, rate, 0.1) : cwAudio(o, 16, 600, rate, 0.1)));
  const a = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let off = 0; for (const p of parts) { a.set(p, off); off += p.length; }
  const d = new CwDecoder({ sampleRate: rate, toneHz: 600, afcHz: 250, wpm: 20 }); let out = ''; d.onText = (t) => { out += t; };
  for (let i = 0; i < a.length; i += 1024) d.process(a.subarray(i, i + 1024));
  ok(out.includes('K7STY TNX UR 579 579 BK') && out.includes('TU 599 AZ 73'), `two stations, 16 and 30 wpm: "${out.replace(/\s+/g, ' ').trim()}"`);
}
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All CW decoder tests passed');
