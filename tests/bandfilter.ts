// New references for every program, the Band activity filters, the New references hunt and automatic Find spot.
import { isNewRef, newRefLabel, newRefsOf, workedRefs } from '../src/refs/newref';
import { matches, passesBandFilter, tagsFor, type HuntCtx, type Tag } from '../src/ft8/hunt';
import { parse } from '../src/ft8/messages';
import { autoSpot } from '../src/digi/lanes';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

// ---- New references ----
const log = [
  { theirSig: 'POTA', theirRef: 'US-0001,US-0002' }, { theirSig: '', theirRef: 'US-0003' },
  { theirSig: 'SOTA', theirRef: 'W7A/MN-001' }, { theirSig: 'WWFF', theirRef: 'KFF-1234' },
];
const worked = workedRefs(log);
ok(worked.get('POTA')!.has('US-0003') && worked.get('POTA')!.size === 3, 'POTA refs from the log, including ones with no program');
const c = { worked, huntedParks: new Set(['US-0001', 'US-0002', 'US-0003', 'US-0500']), haveLog: true };
ok(!isNewRef('US-0500', 'POTA', c) && isNewRef('US-0600', 'POTA', c), 'POTA: hunted list and log');
ok(!isNewRef('W7A/MN-001', 'SOTA', c) && isNewRef('w7a/mn-002', 'SOTA', c), 'SOTA summits from the log (any case)');
ok(!isNewRef('KFF-1234', 'WWFF', c) && isNewRef('KFF-9999', 'WWFF', c), 'WWFF');
ok(isNewRef('B/G-0001', 'WWBOTA', c), 'a program never worked: everything is new');
ok(!isNewRef('3Y0J', 'DX', c) && !isNewRef('X', 'Contest', c), 'DX and contests have no references');
ok(!isNewRef('KFF-9999', 'WWFF', { worked: new Map(), haveLog: false }), 'empty log: nothing called new');
ok(newRefLabel('POTA') === 'NEW PARK' && newRefLabel('SOTA') === 'NEW SUMMIT' && newRefLabel('WWBOTA') === 'NEW BUNKER' && newRefLabel('PARC') === 'NEW PARC', 'labels');
ok(newRefsOf([{ id: 'US-0001' }, { id: 'US-0700' }, { id: 'W7A/MN-001', sig: 'SOTA' }], 'POTA', c).map((r) => r.id).join() === 'US-0700', 'new refs of a spot (two-fer with a summit)');

// ---- Band activity tags and filters ----
const ctx: HuntCtx = {
  myCall: 'K7STY', me: null, dxccOf: (call) => (call.startsWith('JA') ? { dxcc: 339, name: 'Japan', continent: 'AS' } as never : call.startsWith('K') || call.startsWith('W') ? { dxcc: 291, name: 'United States', continent: 'NA' } as never : null),
  workedToday: (call) => call === 'W1TOD', workedGrids: new Set(['FN31']), workedDxcc: new Set([291]),
  workedCalls: new Set(['W1AW', 'W1TOD', 'K1BND']), workedCallsBand: new Set(['W1TOD', 'K1BND']), workedGridsBand: new Set(['FN31']), workedDxccBand: new Set([291]), band: '20',
  activatorOf: (call) => (call === 'K2PRK' ? { sig: 'POTA', refs: ['US-0700'] } : call === 'K3OLD' ? { sig: 'POTA', refs: ['US-0001'] } : undefined),
  isNewRef: (ref, sig) => isNewRef(ref, sig, c), program: '',
};
const tags = (msg: string): Tag[] => tagsFor(parse(msg, 'K7STY'), ctx);
const has = (t: Tag[], k: string) => t.some((x) => x.kind === k);
ok(has(tags('CQ POTA K2PRK FN20'), 'newref') && !has(tags('CQ POTA K3OLD FN20'), 'newref'), 'Band activity: NEW PARK only for an unworked park');
ok(tags('CQ POTA K2PRK FN20').find((t) => t.kind === 'newref')!.text === 'NEW PARK', 'Band activity tag text');
const pass = (msg: string, only: Parameters<typeof passesBandFilter>[1], hide: Parameters<typeof passesBandFilter>[2] = 'off') => passesBandFilter(tags(msg), only, hide);
ok(pass('CQ JA1XYZ PM95', ['newdxcc']) && !pass('CQ W9ABC EN52', ['newdxcc']), 'only new DXCC');
ok(pass('CQ W9ABC EN52', ['newgrid']) && !pass('CQ W9ABC FN31', ['newgrid']), 'only new grids');
ok(pass('CQ W1AW FN31', ['newband']) && !pass('CQ K1BND FN31', ['newband']), 'only new on this band (W1AW worked on another band)');
ok(pass('CQ POTA K3OLD FN20', ['act']) && !pass('CQ POTA K3OLD FN20', ['newref']) && pass('CQ POTA K2PRK FN20', ['newref']), 'activators vs new references');
ok(pass('CQ JA1XYZ PM95', ['newref', 'newdxcc']) && !pass('CQ W9ABC FN31', ['newref', 'newdxcc']), 'only-filters combine as OR');
ok(!pass('CQ W1AW FN31', [], 'any') && pass('CQ W1AW FN31', [], 'band') && !pass('CQ K1BND FN31', [], 'band'), 'hide worked anywhere / on this band');
ok(pass('CQ W9ABC EN52', [], 'off'), 'no filter: everything shows');

// ---- New references hunt ----
ok(matches('newrefs', parse('CQ POTA K2PRK FN20', 'K7STY'), ctx) && !matches('newrefs', parse('CQ POTA K3OLD FN20', 'K7STY'), ctx), 'hunt New references');
ok(!matches('newrefs', parse('CQ POTA K2PRK FN20', 'K7STY'), { ...ctx, program: 'SOTA' }), 'hunt New references respects the program');

// ---- Automatic Find spot ----
const o = { width: 60, min: 200, max: 2900 };
const lanes = [{ lo: 300, hi: 700 }, { lo: 1200, hi: 1800 }];
ok(autoSpot(lanes, o, 1400) === null, 'auto: stays while its spot is still clear');
const moved = autoSpot(lanes, o, 900);
ok(!!moved && moved.hz >= 300 && moved.hz + 50 <= 1800 && !(moved.hz > 700 && moved.hz < 1200), `auto: moves when its spot is busy (${moved?.hz})`);
const hound = autoSpot(lanes, o, 500, 1000);
ok(!!hound && hound.hz >= 1200, `auto in Hound stays above 1000 Hz (${hound?.hz})`);
ok(autoSpot([], o, 900) === null, 'auto: nowhere clear, no move');

console.log(fail ? `\n${fail} failed` : '\nAll band filter / new reference tests passed');
process.exit(fail ? 1 : 0);
