import { encodeHell, HELL_ROWS, hellColumns, HellDecoder } from '../src/digi/hell';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
ok(hellColumns('I').length === 7 && hellColumns('I')[2] === 0x3fff, `I's middle column is solid (${hellColumns('I')[2].toString(16)})`);
for (const rate of [8000, 48000]) {
  const sig = encodeHell('K7STY', 1000, rate, 0.5);
  const d = new HellDecoder(1000, rate);
  const cols: number[] = [];
  d.onColumn = (c) => { let v = 0; for (let r = 0; r < HELL_ROWS; r++) if (c[r] > 0.5) v |= 1 << r; cols.push(v); };
  d.process(sig);
  const want = [0, 0, ...[...' K7STY '].flatMap(hellColumns)];
  // A receiver paints whatever phase it lands on; compare allowing for a pixel or two of delay.
  const bitsOf = (cs: number[]) => cs.flatMap((c) => Array.from({ length: HELL_ROWS }, (_, r) => (c >> r) & 1));
  const got = bitsOf(cols), exp = bitsOf(want);
  let best = 0;
  for (let k = 0; k <= 3; k++) { let same = 0; for (let i = 0; i < exp.length; i++) if (got[i + k] === exp[i]) same++; best = Math.max(best, same / exp.length); }
  ok(best > 0.97, `${rate} Hz: ${(100 * best).toFixed(1)}% of pixels right`);
}
console.log(failed ? `${failed} FAILED` : 'All Hell tests passed');
process.exit(failed ? 1 : 0);
