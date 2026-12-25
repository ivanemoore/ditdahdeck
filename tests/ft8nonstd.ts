// FT8 with a nonstandard call (W1AW/5AR, PJ4/K1ABC): the sequencer's messages use WSJT-X's forms, and each one goes
// out as a real FT8 message (not 13 characters of free text), decoding to both full calls when the calls are known.
import assert from 'node:assert/strict';
import { decodeFT8, encodeFT8, HashCallBook } from '@e04/ft8ts';
import { answer, callCq, isStdCall, onDecode, parse, txMessage, type Qso } from '../src/ft8/messages';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

/** Send a message through FT8 and decode it with a hash book that knows these calls. */
function overAir(msg: string, calls: string[]): string {
  const wave = encodeFT8(msg, { sampleRate: 12000, baseFrequency: 1500 });
  const x = new Float32Array(15 * 12000);
  x.set(wave.subarray(0, Math.min(wave.length, x.length - 6000)), 6000);
  const book = new HashCallBook();
  for (const c of calls) book.save(c);
  const d = decodeFT8(x, { sampleRate: 12000, hashCallBook: book });
  return d[0]?.msg ?? '(nothing)';
}

await t('standard and nonstandard calls', () => {
  for (const c of ['K7STY', 'W1AW', 'KD9QRS', 'K7STY/P', 'G4ABC', 'VE3LMN']) assert.ok(isStdCall(c), c);
  for (const c of ['W1AW/5AR', 'PJ4/K1ABC', 'VK9/W1ABC', 'N0CALLX', '3DA0XYZ']) assert.ok(!isStdCall(c), c);
});

await t('answering W1AW/5AR: no plain "W1AW/5AR K7STY DM43" (it would arrive as "W1AW/5AR K7ST")', () => {
  const me = { call: 'K7STY', grid: 'DM43cf' };
  const q: Qso = answer(parse('CQ W1AW/5AR'), -7, 1416, 'K7STY');
  const msgs = (['call', 'report', 'rreport', 'rr73', '73'] as const).map((stage) => txMessage({ ...q, stage, sentSnr: 6 }, me)!);
  assert.deepEqual(msgs, ['<W1AW/5AR> K7STY', '<W1AW/5AR> K7STY +06', '<W1AW/5AR> K7STY R+06', '<W1AW/5AR> K7STY RR73', 'W1AW/5AR <K7STY> 73']);
  for (const m of msgs) assert.equal(overAir(m, ['K7STY', 'W1AW/5AR']), m, m);
  // What the old message turned into.
  assert.equal(overAir('W1AW/5AR K7STY DM43', ['K7STY']), 'W1AW/5AR K7ST');
});

await t('my call nonstandard (PJ4/K7STY): CQ and the exchange in WSJT-X\'s forms', () => {
  const me = { call: 'PJ4/K7STY', grid: 'FK52' };
  assert.equal(txMessage(callCq(), me), 'CQ PJ4/K7STY');
  const q: Qso = answer(parse('CQ W9XYZ EN52'), -11, 1200, 'PJ4/K7STY');
  const msgs = (['call', 'report', 'rreport', 'rr73', '73'] as const).map((stage) => txMessage({ ...q, stage, sentSnr: -11 }, me)!);
  assert.deepEqual(msgs, ['<W9XYZ> PJ4/K7STY', 'W9XYZ <PJ4/K7STY> -11', 'W9XYZ <PJ4/K7STY> R-11', '<W9XYZ> PJ4/K7STY RR73', '<W9XYZ> PJ4/K7STY 73']);
  for (const m of [...msgs, 'CQ PJ4/K7STY']) assert.equal(overAir(m, ['W9XYZ', 'PJ4/K7STY']), m, m);
});

await t('their reply with my call hashed is understood as being to me', () => {
  const p = parse('<K7STY> W1AW/5AR RR73');
  assert.equal(p.to, 'K7STY'); assert.equal(p.from, 'W1AW/5AR'); assert.equal(p.kind, 'RR73');
  const r = parse('K7STY <W1AW/5AR> +06');
  assert.equal(r.to, 'K7STY'); assert.equal(r.from, 'W1AW/5AR'); assert.equal(r.report, 6);
});

await t('a DXpedition message answering two stations: the part for me drives the QSO', () => {
  const me = { call: 'K7STY', grid: 'DM43cf' };
  const m = 'K7STY RR73; W6CZ <W1AW/5AR> -10';
  const p = parse(m, 'K7STY');
  assert.equal(p.to, 'K7STY'); assert.equal(p.from, 'W1AW/5AR'); assert.equal(p.kind, 'RR73');
  assert.equal(p.parts?.length, 2);
  assert.deepEqual([p.parts![1].to, p.parts![1].from, p.parts![1].kind, p.parts![1].report], ['W6CZ', 'W1AW/5AR', 'REPORT', -10]);
  // W6CZ reads its report from the same message.
  const w = parse(m, 'W6CZ');
  assert.equal(w.kind, 'REPORT'); assert.equal(w.report, -10); assert.equal(w.from, 'W1AW/5AR');
  // My report the other way round: "W6CZ RR73; K7STY <W1AW/5AR> -10".
  assert.equal(parse('W6CZ RR73; K7STY <W1AW/5AR> -10', 'K7STY').kind, 'REPORT');
  // In a QSO at the R-report stage, it finishes the QSO.
  const q: Qso = { ...answer(parse('CQ W1AW/5AR'), -7, 1416, 'K7STY'), stage: 'rreport', rcvdReport: 2, sentSnr: -12 };
  const n = onDecode(q, p, -10, 1416, 'K7STY');
  assert.equal(n.stage, '73'); assert.ok(n.logReady);
  assert.equal(txMessage(n, me), 'W1AW/5AR <K7STY> 73');
  // And it goes over the air as one message.
  assert.equal(overAir(m, ['K7STY', 'W6CZ', 'W1AW/5AR']), m);
});

await t('standard calls are unchanged', () => {
  const q: Qso = answer(parse('CQ POTA W7ABC DM42'), -5, 900, 'K7STY');
  assert.equal(txMessage(q, { call: 'K7STY', grid: 'DM43cf' }), 'W7ABC K7STY DM43');
});

console.log(fails ? `${fails} FAILED` : 'All FT8 nonstandard-call tests passed');
process.exit(fails ? 1 : 0);
