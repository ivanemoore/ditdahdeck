import { mergeSpots, type Spot } from '../src/spots/spots';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const sp = (id: string, call: string, khz: number, sig: string, ref: string, t: number, source: string): Spot =>
  ({ id, call, freqHz: khz * 1000, mode: 'CW', sig, sigs: sig === 'DX' ? [] : [sig], refs: ref ? [{ id: ref }] : [], time: t, comment: id, spotter: 'X', source, skimmer: false, qrt: false });
const list = [
  sp('a', 'K7STY', 14062.0, 'POTA', 'US-4432', 100, 'POTA'),
  sp('b', 'K7STY', 14062.4, 'WWFF', 'KFF-4432', 200, 'WWFF'),
  sp('c', 'k7sty', 14061.9, 'DX', '', 300, 'Cluster'),
  sp('d', 'K7STY', 7062.0, 'POTA', 'US-4432', 150, 'POTA'),
  sp('e', 'W1AW', 14062.0, 'POTA', 'US-0001', 50, 'POTA'),
];
const m = mergeSpots(list);
const k = m.find((x) => x.call.toUpperCase() === 'K7STY' && x.freqHz > 14e6)!;
ok(m.length === 3, `5 spots → 3 lines (${m.length})`);
ok(k.id === 'c' && k.comment === 'c', 'newest spot leads');
ok(k.sig === 'WWFF' || k.sig === 'POTA', `program kept from the older spot (${k.sig})`);
ok(k.sigs.join() === 'WWFF,POTA' && k.refs.length === 2, `programs and references combined (${k.sigs} ${k.refs.map((r) => r.id)})`);
ok(k.merged === 3 && k.sources!.join() === 'Cluster,WWFF,POTA', 'sources listed');
ok(list[0].sigs.length === 1, 'input spots untouched');
console.log(failed ? `${failed} FAILED` : 'All spot merge tests passed');
process.exit(failed ? 1 : 0);
