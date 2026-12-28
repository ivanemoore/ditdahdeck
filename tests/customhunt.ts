import { customMatch, DEFAULT_CUSTOM_HUNT, doneToday, pickTarget, type HuntCtx } from '../src/ft8/hunt';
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
// New references (TODO from Dec 2026): an activator at a park you haven't worked, even a station worked before.
{
  const acts: Record<string, { sig: string; refs: string[] }> = { W1AW: { sig: 'POTA', refs: ['US-0001'] }, K1ABC: { sig: 'POTA', refs: ['US-4432'] }, N0XYZ: { sig: 'SOTA', refs: ['W7A/CE-001'] } };
  const newRef = (r: string) => r !== 'US-4432';
  const rc = (c: Partial<typeof DEFAULT_CUSTOM_HUNT>): HuntCtx => ({ ...base(c), activatorOf: (call) => acts[call], isNewRef: newRef });
  const rm = (msg: string, c: Partial<typeof DEFAULT_CUSTOM_HUNT>) => customMatch(parse(msg), rc(c), rc(c).custom!);
  ok(rm('CQ POTA W1AW FN31', { newRefs: true }) === 'newref', 'new reference from a station already worked on this band');
  ok(rm('CQ POTA K1ABC FN42', { newRefs: true }) === null, 'a park already worked is not a new reference');
  ok(rm('CQ N0XYZ DM43', { newRefs: true }) === 'newref' && rm('CQ N0XYZ DM43', { newRefs: true, program: 'POTA' }) === null, 'program choice applies');
  ok(rm('CQ POTA W1AW FN31', {}) === null, 'off unless ticked');
  const t2 = pickTarget([{ p: parse('CQ DL1ABC JO62'), snr: 10, item: 1 }, { p: parse('CQ POTA W1AW FN31'), snr: -12, item: 2 }], 'custom', rc({ newRefs: true, newGrid: true }), new Set());
  ok(t2?.item === 2, 'a new reference is answered before a stronger new grid');
  // Found in review (Dec 2026): worked today at one park, then at a new park the same day, the hunt still skipped them.
  const today = (c: Partial<typeof DEFAULT_CUSTOM_HUNT>): HuntCtx => ({ ...rc(c), workedToday: (call) => call === 'W1AW' || call === 'K1ABC' });
  ok(!doneToday(parse('CQ POTA W1AW FN31'), 'custom', today({ newRefs: true })), 'worked today, now at a new park: called again (Custom)');
  ok(!doneToday(parse('CQ POTA W1AW FN31'), 'newrefs', today({})), 'worked today, now at a new park: called again (New references)');
  ok(doneToday(parse('CQ POTA K1ABC FN42'), 'newrefs', today({})), 'worked today at a park already worked: not again');
  ok(doneToday(parse('CQ POTA W1AW FN31'), 'activators', today({})), 'other hunts: worked today means done');
  ok(pickTarget([{ p: parse('CQ POTA W1AW FN31'), snr: -5, item: 1 }], 'custom', today({ newRefs: true }), new Set())?.item === 1, 'pickTarget calls them');
}
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All custom hunt tests passed');
