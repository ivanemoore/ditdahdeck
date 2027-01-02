// FT8 message parsing + QSO sequencer tests (WSJT-X standard flows).
import { parse, fmtReport, txMessage, answer, callCq, onDecode, afterTx, type Qso } from '../src/ft8/messages';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const me = { call: 'K7STY', grid: 'DM43cf', cqMod: 'POTA' };

// Parsing
let p = parse('CQ POTA W1AW FN31');
ok(p.kind === 'CQ' && p.from === 'W1AW' && p.grid === 'FN31' && p.cqMod === 'POTA', 'CQ POTA with grid');
p = parse('CQ W1AW FN31'); ok(p.kind === 'CQ' && p.from === 'W1AW' && !p.cqMod, 'plain CQ');
p = parse('CQ DX G4ABC IO91'); ok(p.cqMod === 'DX' && p.from === 'G4ABC', 'CQ DX');
p = parse('K7STY W1AW RR73'); ok(p.kind === 'RR73' && p.to === 'K7STY' && p.from === 'W1AW', 'RR73 is not a grid');
p = parse('K7STY W1AW R-07'); ok(p.kind === 'RREPORT' && p.report === -7, 'R-report');
p = parse('K7STY W1AW +03'); ok(p.kind === 'REPORT' && p.report === 3, 'report');
p = parse('K7STY <PJ4/K1ABC> 73'); ok(p.kind === '73' && p.from === 'PJ4/K1ABC', 'hashed call stripped');
ok(fmtReport(-7.6) === '-08' && fmtReport(4) === '+04' && fmtReport(-40) === '-30', 'report formatting');

// Answering a CQ: W1AW calls CQ; we reply, exchange reports, they send RR73, we send 73 and log.
let q: Qso = answer(parse('CQ W1AW FN31'), -12, 1500);
ok(txMessage(q, me) === 'W1AW K7STY DM43', 'answer → Tx1 with my grid');
q = afterTx(q, 5);
q = onDecode(q, parse('K7STY W1AW -09'), -11, 1500, 'K7STY');
ok(q.stage === 'rreport' && q.rcvdReport === -9 && txMessage(q, me) === 'W1AW K7STY R-12', 'their report → R + my report of them');
q = afterTx(q, 5);
q = onDecode(q, parse('K7STY W1AW RR73'), -10, 1500, 'K7STY');
ok(q.stage === '73' && q.logReady && txMessage(q, me) === 'W1AW K7STY 73', 'RR73 → send 73, ready to log');
q = afterTx(q, 5);
ok(q.stage === 'done', 'done after 73');

// Calling CQ: the last station's 73 arriving after our RR73 doesn't end the CQ run (seen on the air).
{
  let c: Qso = callCq();
  c = onDecode(c, parse('K7STY W1FAM 73'), -16, 2799, 'K7STY');
  ok(c.stage === 'cq' && !c.partner && txMessage(c, me) === 'CQ POTA K7STY DM43', 'a late 73 while calling CQ is ignored');
  c = onDecode(c, parse('K7STY W1FAM RR73'), -16, 2799, 'K7STY');
  ok(c.stage === 'cq', 'and a late RR73');
  c = onDecode(c, parse('K7STY K6FW FN42'), -18, 2480, 'K7STY');
  ok(c.stage === 'report' && c.partner === 'K6FW', 'a new caller still starts a QSO');
}

// Calling CQ: someone answers with a grid; we send report, they send R-report, we send RR73 (log).
q = callCq();
ok(txMessage(q, me) === 'CQ POTA K7STY DM43', 'CQ POTA message');
q = afterTx(q, 5);
q = onDecode(q, parse('W9XYZ N0AA R-01'), -5, 900, 'K7STY');
ok(q.stage === 'cq' && !q.partner, 'ignores messages to other stations');
q = onDecode(q, parse('K7STY KD9QRP EN61'), -15, 1820, 'K7STY');
ok(q.partner === 'KD9QRP' && q.stage === 'report' && txMessage(q, me) === 'KD9QRP K7STY -15', 'caller answers → send report');
q = afterTx(q, 5);
q = onDecode(q, parse('K7STY KD9QRP R-08'), -14, 1820, 'K7STY');
ok(q.stage === 'rr73' && q.logReady && q.rcvdReport === -8 && txMessage(q, me) === 'KD9QRP K7STY RR73', 'R-report → RR73 + log');
q = onDecode(q, parse('K7STY W5ABC EM10'), -3, 600, 'K7STY');
ok(q.partner === 'KD9QRP', 'other callers ignored mid-QSO');
q = afterTx(q, 5);
ok(q.stage === 'done', 'RR73 sent once');

// Tail-ender calls with report directly; and giving up after repeats.
q = answer(parse('K7STY W1AW -05'), -7, 1000, 'K7STY');
ok(q.stage === 'rreport' && txMessage(q, me) === 'W1AW K7STY R-07', 'station that already sent us a report → R-report');
q = answer(parse('CQ W1AW FN31'), -20, 1000);
for (let i = 0; i < 4; i++) q = afterTx(q, 4);
ok(q.stage === 'done' && /gave up/.test(q.note ?? ''), 'gives up after max repeats');

q = answer(parse('K7STY N0XYZ EM12'), -9, 700, 'K7STY');
ok(q.stage === 'report' && txMessage(q, me) === 'N0XYZ K7STY -09', 'clicking a station calling me with a grid → send report');
q = answer(parse('W1AW N0XYZ EM12'), -9, 700, 'K7STY');
ok(q.stage === 'call' && txMessage(q, me) === 'N0XYZ K7STY DM43', 'clicking a station working someone else → call it');
// Answering a station that called us (while hunting, or from the line of callers) must not turn on a CQ run:
// cqMode would make the app call CQ when the QSO ends (Dec 2026: Hunt Custom started calling CQ after W4DOU).
for (const m of ['K7STY N0XYZ EM12', 'K7STY N0XYZ R-09', 'K7STY N0XYZ -05']) {
  q = answer(parse(m), -9, 700, 'K7STY');
  ok(!q.cqMode, `answering "${m}" doesn't start a CQ run`);
  while (q.stage !== 'done' && q.stage !== 'idle') { q = onDecode(q, parse('K7STY N0XYZ RR73'), -9, 700, 'K7STY'); q = afterTx(q, 5); }
  ok(!q.cqMode, `…and after the QSO ends there's no CQ to go back to ("${m}")`);
}
// Contest exchange (RTTY Roundup message: RST + serial or state), PRO DIGI in FT4 and RTTY Roundup in FT8.
{
  const { contestRst } = await import('../src/ft8/messages');
  const c = parse('K7STY YO2RR 579 0013');
  ok(c.kind === 'XCH' && c.rst === '579' && c.exch === '13', `their exchange: RST and serial (${JSON.stringify(c)})`);
  const r = parse('TU; K7STY W1AW R 589 CT');
  ok(r.kind === 'RXCH' && r.to === 'K7STY' && r.from === 'W1AW' && r.exch === 'CT', 'R + exchange, with TU; in front');
  ok(parse('K7STY W1AW R 589').kind === 'OTHER', 'no exchange after the RST: not an exchange');
  ok(contestRst(-24) === '529' && contestRst(0) === '589' && contestRst(10) === '599', 'RST from the SNR');
  const mc = { call: 'K7STY', grid: 'DM43cf', cqMod: 'PDC', exch: '001' };
  // Running: CQ PDC; YO2RR sends his exchange; we send R + ours; his RR73 logs it and we go back to CQ (no 73).
  let k: Qso = callCq();
  ok(txMessage(k, mc) === 'CQ PDC K7STY DM43', 'CQ PDC');
  k = onDecode(k, c, -8, 900, 'K7STY');
  ok(k.stage === 'rreport' && k.rcvdExch === '13' && txMessage(k, mc) === 'YO2RR K7STY R 569 001', `runner: R + RST + our serial (${txMessage(k, mc)})`);
  k = afterTx(k, 5);
  k = onDecode(k, parse('K7STY YO2RR RR73'), -8, 900, 'K7STY');
  ok(k.stage === 'done' && k.logReady && k.cqMode, 'RR73 ends it, ready to log, back to CQ');
  // Answering: we send RST + serial; their R + exchange → RR73 and log.
  let a = answer(parse('CQ PDC YO2RR KN05'), -16, 1200, 'K7STY');
  ok(txMessage(a, mc) === 'YO2RR K7STY 549 001', `answering: RST + our serial instead of a grid (${txMessage(a, mc)})`);
  a = afterTx(a, 5);
  a = onDecode(a, parse('K7STY YO2RR R 579 0042'), -16, 1200, 'K7STY');
  ok(a.stage === 'rr73' && a.logReady && a.rcvdExch === '42' && txMessage(a, mc) === 'YO2RR K7STY RR73', 'their R + exchange → RR73, ready to log');
  // The serial we sent stays with the QSO, even if ours moves on meanwhile.
  ok(txMessage({ ...k, stage: 'rreport', sentExch: '001' }, { ...mc, exch: '002' }) === 'YO2RR K7STY R 569 001', 'the serial sent is kept for the QSO');
  // Without a contest exchange, the normal sequence.
  ok(txMessage(answer(parse('CQ W1AW FN31'), -12, 1500), me) === 'W1AW K7STY DM43', 'no contest: grids and dB reports as before');
  // A late late "73" after our CQ restarted doesn't stop the CQ; an RXCH doesn't either.
  ok(onDecode(callCq(), parse('K7STY YO2RR R 579 0042'), -10, 900, 'K7STY').stage === 'cq', 'calling CQ: a stray R + exchange is ignored');
}
console.log(failed ? `\n${failed} FAILED` : '\nAll FT8 sequencer tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
