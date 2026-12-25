// WSPR encoder against reference vectors.
import { wsprSymbols, wsprCall, wattsToDbm, nextWsprStart, wsprAudio, nhash, wsprPlan, wsprCompound } from '../src/digi/wspr';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const ref: [string, string, number, string][] = [
  ['K1A', 'FN34', 33, '330022001200111020300301133000020210032120200030130231230203301220013210323210032212110001103232223022001221201312330011232203132202030320112200222132323120031222'],
  ['N6AB', 'CM87', 0, '310022021020133020300121311202000232010320000210132031212023303022233032323230212210132201101210221002201023021110332031032003312222230120110220222332121300031022'],
  ['G1ABC', 'IO83', 37, '330002001020113222322101131222000030010302220232132233010001323222011230301030012232330023121012221020223201003112332211212001332002212320112222202332121302233220'],
  ['KA1BCD', 'AA00', 33, '332202023202111002102321111002022032232322202030310231032201321202033032121030230030332021103032203200203201221312132011230021332022230122110200002312123322231202'],
];
for (const [c, g, p, want] of ref) ok(wsprSymbols(c, g, p).join('') === want, `encodes ${c} ${g} ${p}`);
// lookup3's own test values (Bob Jenkins' driver5), then WSPR's 15-bit hash
ok(nhash('', 0) === 0xdeadbeef && nhash('Four score and seven years ago', 0) === 0x17770551 && nhash('Four score and seven years ago', 1) === 0xcd628161, 'lookup3 hash');
ok(wsprCompound('PJ4/K1ABC')?.base === 'K1ABC' && wsprCompound('K1ABC/P')?.n3 === 60025 && wsprCompound('K1ABC/12')?.n3 === 60038, 'prefix and suffix packing');
ok(wsprPlan('K7STY', 'DM43', 37).map((x) => x.type).join() === '1', 'plain call, 4-character grid: Type 1');
ok(wsprPlan('K7STY', 'DM43cf', 37).map((x) => x.type).join() === '1,3', 'plain call, 6-character grid: Type 1 then 3');
ok(wsprPlan('K7STY/P', 'DM43cf', 37).map((x) => x.type).join() === '2,3' && wsprPlan('PJ4/K1ABC', 'FK52', 33).map((x) => x.type).join() === '2', 'compound call: Type 2 (and 3 with a 6-character grid)');
ok(wsprPlan('K7STY', 'DM43', 37)[0].symbols.join() === wsprSymbols('K7STY', 'DM43', 37).join(), 'Type 1 unchanged');
let bad = 0; for (const c of ['K7STY/QRP', 'ABCD/K7STY']) { try { wsprPlan(c, 'DM43', 37); } catch { bad++; } }
ok(bad === 2, 'calls WSPR cannot carry are refused');
ok(wsprCall('K7STY') === ' K7STY' && wsprCall('W1AW') === ' W1AW ' && wsprCall('K7STY/P') === null, 'callsign normalisation');
ok(wattsToDbm(5) === 37 && wattsToDbm(100) === 50 && wattsToDbm(0.2) === 23, 'watts → dBm');
const t = nextWsprStart(Date.UTC(2026, 0, 1, 12, 3, 30));
ok(t === Date.UTC(2026, 0, 1, 12, 4, 1), 'next even minute + 1 s');
const a = wsprAudio(wsprSymbols('K7STY', 'DM43', 37), 1500, 12000);
ok(Math.abs(a.length / 12000 - 110.6) < 0.1, `110.6 s of audio (${(a.length / 12000).toFixed(1)})`);
let threw = false; try { wsprSymbols('K7STY', 'DM43', 36); } catch { threw = true; }
ok(threw, 'rejects illegal power');
console.log(failed ? `\n${failed} FAILED` : '\nAll WSPR tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
