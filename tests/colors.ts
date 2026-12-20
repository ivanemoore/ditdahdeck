import { tagsFor, type HuntCtx } from '../src/ft8/hunt';
import { parse } from '../src/ft8/messages';
import { categoryOf, colorsWithDefaults, type RowFlags } from '../src/ft8/colors';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const dx: Record<string, { dxcc: number; name: string; continent: string }> = { K: { dxcc: 291, name: 'United States', continent: 'NA' }, J: { dxcc: 339, name: 'Japan', continent: 'AS' }, V: { dxcc: 1, name: 'Canada', continent: 'NA' } };
const ctx: HuntCtx = {
  myCall: 'K7STY', me: dx.K as never, dxccOf: (c) => (dx[c[0]] ?? null) as never, workedToday: () => false,
  workedGrids: new Set(['DM43', 'CN89']), workedDxcc: new Set([291, 1]), activatorOf: () => undefined, program: '',
  workedCalls: new Set(['W1AW', 'VE7WXX']), workedCallsBand: new Set(['W1AW']), workedGridsBand: new Set(['DM43']), workedDxccBand: new Set([291]), band: '20',
};
const kinds = (m: string) => tagsFor(parse(m), ctx).map((t) => t.text).join(',');
ok(kinds('CQ JA1ABC PM95') === 'NEW DXCC,NEW GRID,NEW CALL', `new everything: ${kinds('CQ JA1ABC PM95')}`);
ok(kinds('CQ W1AW DM43') === 'B4 20m', `worked on this band: ${kinds('CQ W1AW DM43')}`);
ok(kinds('CQ VE7WXX CN89') === 'DXCC 20m,GRID 20m,WKD', `worked elsewhere, new on band: ${kinds('CQ VE7WXX CN89')}`);
const c = colorsWithDefaults();
const f = (o: Partial<RowFlags>): RowFlags => ({ tome: false, cq: false, ends: false, newdxcc: false, newdxccband: false, newgrid: false, newgridband: false, activator: false, newcall: false, wkdband: false, wkd: false, ...o });
ok(categoryOf(f({ cq: true, newdxcc: true, newgrid: true }), c) === 'newdxcc', 'New DXCC beats new grid and CQ');
ok(categoryOf(f({ cq: true, wkdband: true }), c) === 'wkdband', 'worked on band greys out a CQ');
ok(categoryOf(f({ cq: true, wkd: true }), c) === 'cq', 'worked elsewhere (off by default) falls through to CQ');
ok(categoryOf(f({ tome: true, newdxcc: true }), c) === 'tome', 'calling me comes first');
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All colour tests passed');
