// CW practice logic: overs, the user's keying decoded, the iambic keyer, scoring and made-up QSOs.
import { chunkWords, compareCopy, ditPattern, generatedQso, IambicKeyer, segmentOvers, TimingDecoder, type DecodedChar } from '../src/cw/practice';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

// Two stations, 600 and 680 Hz, with a pause between overs.
const chars: DecodedChar[] = [];
const say = (t0: number, text: string, tone: number) => { let t = t0; for (const ch of text) { chars.push({ t, ch, tone, wpm: 20 }); t += 0.3; } return t; };
let t = say(1, 'CQ POTA DE W1AW K', 600);
t = say(t + 3, 'K7STY', 680);
t = say(t + 3, 'K7STY 5NN MA BK', 600);
t = say(t + 0.5, ' TU', 600); // same station keeps going after a short pause
t = say(t + 3, 'BK 5NN AZ 73', 680);
const overs = segmentOvers(chars);
ok(overs.length === 4, `four overs (${overs.map((o) => o.text).join(' | ')})`);
ok(overs.map((o) => o.side).join('') === 'ABAB', `sides by tone: ${overs.map((o) => o.side).join('')}`);
ok(overs[2].text === 'K7STY 5NN MA BK TU', 'short pause stays in the same over');

// Same tone for both: sides alternate.
const flat = chars.map((c) => ({ ...c, tone: 600 }));
ok(segmentOvers(flat).map((o) => o.side).join('') === 'ABAB', 'same tone: sides alternate');

// Keying decoded from timings (20 WPM: dit 60 ms).
{
  const dec = new TimingDecoder(20);
  let out = '';
  dec.onText = (x) => { out += x; };
  let now = 0;
  const pat = ditPattern('CQ DE K7STY');
  for (let i = 0; i < pat.length; i++) {
    const ms = pat[i] * 60;
    if (i % 2 === 0) { dec.down(now); now += ms; dec.up(now); }
    else { now += ms; dec.gap(now); }
  }
  dec.gap(now + 1000); dec.gap(now + 2000);
  dec.reset();
  ok(out.trim() === 'CQ DE K7STY', `decodes keying: "${out.trim()}"`);
}
// Follows a different speed (30 WPM).
{
  const dec = new TimingDecoder(15);
  let out = '';
  dec.onText = (x) => { out += x; };
  let now = 0;
  const pat = ditPattern('TEST TEST PARIS');
  for (let i = 0; i < pat.length; i++) { const ms = pat[i] * 40; if (i % 2 === 0) { dec.down(now); now += ms; dec.up(now); } else { now += ms; dec.gap(now); } }
  dec.gap(now + 1000); dec.reset();
  ok(out.trim().endsWith('PARIS') && dec.wpm >= 25, `follows 30 WPM: "${out.trim()}" (${dec.wpm} wpm)`);
}

// Iambic keyer: holding dit gives dits; a squeeze alternates.
(async () => {
  const log: string[] = [];
  let downAt = 0;
  let clock = 0;
  const sleep = async (ms: number) => { clock += ms; await Promise.resolve(); };
  const k = new IambicKeyer(20, 'A', (d) => { if (d) downAt = clock; else log.push(clock - downAt > 100 ? '-' : '.'); }, sleep);
  k.paddle('dit', true); k.paddle('dah', true);
  for (let i = 0; i < 6; i++) await Promise.resolve();
  k.paddle('dit', false); k.paddle('dah', false);
  for (let i = 0; i < 50; i++) await Promise.resolve();
  ok(log.length >= 2 && log[0] === '.' && log[1] === '-', `squeeze alternates: ${log.join('')}`);
  // Ultimatic: hold dit, then add dah: dahs keep coming while both are held.
  const ul: string[] = [];
  let uDown = 0;
  const ku = new IambicKeyer(20, 'U', (d) => { if (d) uDown = clock; else ul.push(clock - uDown > 100 ? '-' : '.'); }, sleep);
  ku.paddle('dit', true);
  for (let i = 0; i < 2; i++) await Promise.resolve();
  ku.paddle('dah', true);
  for (let i = 0; i < 10; i++) await Promise.resolve();
  ku.paddle('dit', false); ku.paddle('dah', false);
  for (let i = 0; i < 50; i++) await Promise.resolve();
  ok(ul[0] === '.' && ul.slice(1).length >= 2 && ul.slice(1).every((x) => x === '-'), `ultimatic: last paddle wins (${ul.join('')})`);

  const c = compareCopy('K7STY TU UR 5NN AZ BK', 'K7STY UR 5NN AZ BK');
  ok(Math.abs(c.score - 5 / 6) < 0.01 && c.words.filter((w) => !w.ok).map((w) => w.w).join() === 'TU', `scores copy (${c.score.toFixed(2)}; missed TU)`);
  ok(chunkWords('A B C D E', 2).join('|') === 'A B|C D|E', 'chunks words');
  const q = generatedQso('ragchew', 'K7STY', 42);
  ok(q.overs.length === 6 && q.overs[1].text.includes('K7STY') && q.overs.every((o, i) => o.side === (i % 2 ? 'B' : 'A')), 'made-up ragchew QSO with you as B');
  ok(ditPattern('<AR>').join(',') === '1,1,3,1,1,1,3,1,1', 'prosign <AR> is one run');
  if (failed) { console.log(`${failed} failed`); process.exit(1); }
  console.log('All CW practice tests passed');
})();

// Recorder: CW audio through the real decoder, two stations on different tones → overs with sides.
import { CwDecoder, cwAudio } from '../src/digi/cwdecode';
import { CwRecorder } from '../src/ui/practice';
const chk = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; };
(async () => {
  await new Promise((r) => setTimeout(r, 300));
  const rate = 12000;
  const rec = new CwRecorder();
  const dec = new CwDecoder({ sampleRate: rate, toneHz: 600, afcHz: 250, wpm: 20 });
  dec.onText = (t) => rec.char(t, dec.tone, dec.wpm);
  const silence = new Float32Array(rate * 3);
  const parts = [cwAudio('CQ POTA DE W1AW K', 20, 600, rate, 0.02), silence, cwAudio('K7STY', 20, 700, rate, 0.02), silence, cwAudio('K7STY 5NN MA BK', 20, 600, rate, 0.02), silence];
  for (const p of parts) for (let i = 0; i < p.length; i += 1024) { const c = p.subarray(i, i + 1024); rec.feed(c, rate); dec.process(c); }
  const r = rec.finish(14_062_000);
  chk(r.overs.length === 3, `recorder: ${r.overs.map((o) => `${o.side}:${o.text}`).join(' | ')}`);
  chk(r.overs.map((o) => o.side).join('') === 'ABA', `recorder sides by tone`);
  chk(Math.abs(new Int16Array(r.pcm).length / r.rate - parts.reduce((s, p) => s + p.length, 0) / rate) < 0.05, `recorder keeps the audio at 8 kHz`);
  chk(r.title.includes('W1AW') && r.title.includes('14.062'), `title: ${r.title}`);
})();

// LICW lessons
import { charsOf, drillItem, LICW, lessonChars } from '../src/cw/practice';
{
  const chk2 = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; };
  chk2(LICW[0].lessons.flat().join('') === 'REATINPSGLCDHOFUWB', 'BC1: 18 characters in LICW order');
  chk2(LICW[1].lessons.flat().length === 26 && LICW[1].lessons.length === 9, 'BC2: 26 characters in 9 lessons');
  chk2(lessonChars('BC1', 1, 'review').join('') === 'REATIN', 'BC1 lesson 2 with earlier lessons');
  chk2(lessonChars('BC2', 0, 'review').length === 21, 'BC2 lesson 1 includes all of BC1');
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const items = Array.from({ length: 50 }, () => drillItem(['R', 'E', 'A'], 2, rnd));
  chk2(items.every((x) => x.length === 2 && /^[REA]+$/.test(x)), 'pairs use only the lesson letters');
  const w = drillItem(lessonChars('BC1', 2, 'review'), 'words', rnd);
  chk2([...w].every((c) => 'REATINPSG'.includes(c)), `words from learned letters: ${w}`);
  chk2(charsOf('R<AR>5').join('|') === 'R|<AR>|5', 'prosigns count as one character');
}
// Part 2: QSOs from your log, weakest characters, recording files.
{
  const { generatedQso: g, weakestChars, recsToFile, recsFromFile } = await import('../src/cw/practice');
  const q = g('pota', 'K7STY', 42, { call: 'n0abc', name: 'Jason Gregory', st: 'GA', park: 'US-0262', rst: '599' });
  const t = q.overs.map((o) => o.text).join(' ');
  ok(q.title.includes('N0ABC') && q.title.includes('US-0262') && t.includes('5NN') && t.includes('GA'), `QSO from a logged contact: ${q.overs[2].text}`);
  const r = g('ragchew', 'K7STY', 7, { call: 'W1AW', name: 'Hiram Percy' });
  ok(r.overs.some((o) => o.text.includes('NAME HIRAM')), 'first name only');
  ok(weakestChars({ A: [9, 10], B: [2, 10], C: [5, 10], D: [0, 1], E: [10, 10] }).join('') === 'BCA', 'weakest characters (tried 3+ times, not perfect)');
  const pcm = new Int16Array([1, -2, 300, -32768, 32767]).buffer;
  const back = recsFromFile(recsToFile([{ id: 'x1', title: 'Test', date: '2026-12-21', freqHz: 7030000, rate: 8000, pcm, chars: [], overs: [{ start: 0, end: 1, text: 'CQ', side: 'A', tone: 600, wpm: 20 }] }]));
  ok(back.length === 1 && Array.from(new Int16Array(back[0].pcm)).join() === '1,-2,300,-32768,32767' && back[0].overs[0].text === 'CQ', 'recording file round trip keeps the audio');
  let threw = false; try { recsFromFile('{"kind":"other"}'); } catch { threw = true; }
  ok(threw, 'rejects files that aren\'t recordings');
}
if (failed) process.exit(1);
