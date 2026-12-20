import { customMatch, DEFAULT_CUSTOM_HUNT, pickTarget, type HuntCtx } from '../src/ft8/hunt';
import { parse } from '../src/ft8/messages';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const dx: Record<string, { dxcc: number; name: string; continent: string; prefix: string }> = { K: { dxcc: 291, name: 'United States', continent: 'NA', prefix: 'K' }, J: { dxcc: 339, name: 'Japan', continent: 'AS', prefix: 'JA' }, V: { dxcc: 150, name: 'Australia', continent: 'OC', prefix: 'VK' }, D: { dxcc: 230, name: 'Germany', continent: 'EU', prefix: 'DL' } };
const base = (custom: Partial<typeof DEFAULT_CUSTOM_HUNT>): HuntCtx => ({
  myCall: 'K7STY', me: dx.K as never, dxccOf: (c) => (dx[c[0]] ?? null) as never, workedToday: () => false,
  workedGrids: new Set(['DM43']), workedDxcc: new Set([291, 339]), activatorOf: () => undefined, program: '',
  workedCalls: new Set(['W1AW']), workedCallsBand: new Set(['W1AW']), workedGridsBand: new Set(), workedDxccBand: new Set([291]), band: '20',
  custom: { ...DEFAULT_CUSTOM_HUNT, newDxcc: false, ...custom },
});
const m = (msg: string, c: Partial<typeof DEFAULT_CUSTOM_HUNT>, snr?: number) => customMatch(parse(msg), base(c), base(c).custom!, snr);
ok(m('CQ VK2ABC QF56', { calls: 'VK*' }) === 'call', 'callsign wildcard VK*');
ok(m('CQ K1ABC/P FN42', { calls: '*/P' }) === 'call', 'portable wildcard */P');
ok(m('CQ JA1XYZ PM95', { countries: 'Japan' }) === 'country' && m('CQ JA1XYZ PM95', { countries: 'ja' }) === 'country', 'country by name and prefix');
ok(m('CQ K1ABC FN31', { grids: 'FN' }) === 'grid' && m('CQ K1ABC FN31', { grids: 'FN31' }) === 'grid' && m('CQ K1ABC FM18', { grids: 'FN' }) === null, 'grid field and square');
ok(m('CQ DL1ABC JO62', { continents: 'EU' }) === 'continent', 'continent');
ok(m('CQ DL1ABC JO62', { newDxcc: true }) === 'newdxcc' && m('CQ JA1XYZ PM95', { newDxcc: true }) === null, 'new DXCC only when never worked');
ok(m('CQ JA1XYZ PM95', { newDxccBand: true }) === 'newdxccband', 'new DXCC on this band');
ok(m('CQ W1AW FN31', { calls: 'W1AW' }) === null && m('CQ W1AW FN31', { calls: 'W1AW', notWorkedBand: false }) === 'call', 'worked-on-band exclusion');
ok(m('CQ VK2ABC QF56', { calls: 'VK*' }, -22) === 'call' && m('CQ VK2ABC QF56', { calls: 'VK*', minSnr: -18 }, -22) === null, 'minimum SNR');
const ctx = base({ newGrid: true, calls: 'VK2ABC' });
const t = pickTarget([{ p: parse('CQ K1ABC FN31'), snr: 5, item: 1 }, { p: parse('CQ VK2ABC QF56'), snr: -15, item: 2 }], 'custom', ctx, new Set());
ok(t?.item === 2, 'listed callsign beats a stronger new grid');
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All custom hunt tests passed');
