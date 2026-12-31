// NanoVNA sweeps (src/vna/nanovna.ts): SWR and impedance from S11, the console (scan, and the older sweep/data way),
// the best match and the 2:1 range, against a pretend NanoVNA on a pretend end-fed antenna.
import assert from 'node:assert/strict';
import { bestOf, NanoVna, parseScan, toSwr } from '../src/vna/nanovna';
import { SimNanoVnaTransport } from '../src/transport/sim-nanovna';

const m = toSwr({ hz: 14e6, re: 0, im: 0 });
assert.ok(Math.abs(m.swr - 1) < 1e-9 && Math.abs(m.r - 50) < 1e-9 && Math.abs(m.x) < 1e-9, 'a perfect match: 1:1, 50 Ω');
assert.ok(Math.abs(toSwr({ hz: 1, re: 1 / 3, im: 0 }).swr - 2) < 1e-9 && Math.abs(toSwr({ hz: 1, re: 1 / 3, im: 0 }).r - 100) < 1e-9, '|Γ| = 1/3: 2:1, 100 Ω');
assert.equal(toSwr({ hz: 1, re: 1, im: 0 }).swr, 99, 'an open: capped at 99');
assert.deepEqual(parseScan('scan 1 2 3\r\n14000000 0.1 -0.2\r\nch> '), [{ hz: 14e6, re: 0.1, im: -0.2 }]);

for (const noScan of [false, true]) {
  const t = new SimNanoVnaTransport({ noScan }), v = new NanoVna(t);
  await v.open();
  assert.match(v.info, /NanoVNA-H 4 · firmware 1\.2\.20/);
  const pts = (await v.sweep(13.5e6, 15e6)).map(toSwr);
  assert.equal(pts.length, 101, `${noScan ? 'older firmware (sweep + data 0)' : 'scan'}: 101 points`);
  const b = bestOf(pts)!;
  assert.ok(Math.abs(b.min.hz - 14.2e6) < 30e3 && b.min.swr < 1.2, `best match near 14.2 MHz (${(b.min.hz / 1e6).toFixed(3)} MHz, ${b.min.swr.toFixed(2)}:1)`);
  assert.ok(b.lo! < 14.2e6 && b.hi! > 14.2e6 && b.hi! - b.lo! < 1.2e6, `2:1 range around it (${(b.lo! / 1e6).toFixed(3)}–${(b.hi! / 1e6).toFixed(3)} MHz)`);
  if (noScan) assert.ok(t.log.includes('data 0'), 'an older firmware gets sweep, frequencies and data 0');
  await v.close();
}
{ // a wide sweep in pieces joins without repeating points
  const v = new NanoVna(new SimNanoVnaTransport());
  await v.open();
  const pts = await v.sweep(1.8e6, 30e6, 4);
  assert.ok(pts.length >= 400 && pts.every((p, i) => !i || p.hz > pts[i - 1].hz), `4 pieces, in order (${pts.length} points)`);
  await v.close();
}
console.log('PASS  NanoVNA: SWR from S11, scan and the older sweep/data way, best match and 2:1 range');
