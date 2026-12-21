import { filterSpots, normalizeSpothole, PROGRAMS } from '../src/spots/spots';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const sp = (comment: string) => normalizeSpothole({ dx_call: 'I0TEST', freq: 7065000, time: 1766300000, comment, mode: 'SSB' })!;
ok(PROGRAMS.includes('DTMBA') && PROGRAMS.includes('JCC') && PROGRAMS.includes('DFCF') && PROGRAMS.includes('IIA'), 'in the Programs list');
const cases: [string, string][] = [
  ['DTMBA I-1616 RM', 'I-1616 RM'], ['DTMBA-I 889VE +I 063', 'I-0889 VE'], ['DTMBA - I- 1561 RM +I 063', 'I-1561 RM'],
  ['DTMBA 1142RM', 'I-1142 RM'], ['DTMBA I1021VE QSY 20m', 'I-1021 VE'], ['Dtmba I 138ra', 'I-0138 RA'], ['DTMBA I-0087MS CIAO', 'I-0087 MS'],
];
for (const [c, ref] of cases) { const s = sp(c); ok(s.sig === 'DTMBA' && s.refs[0]?.id === ref && !s.sigs.includes('DX'), `"${c}" → ${s.sig} ${s.refs[0]?.id}`); }
for (const [c, ref] of [['DFCF-42044 CH.MONTARCHER F 07', '42044'], ['DFCF 11126 ATNO', '11126'], ['WCA F-05272 DFCF 37-095', '37-095']] as [string, string][]) {
  const s = sp(c); ok(s.sig === 'DFCF' && s.refs[0]?.id === ref, `"${c}" → ${s.sig} ${s.refs[0]?.id}`);
}
for (const [c, ref] of [['IIA-Q001 Tremiti', 'Q001'], ['IIA Y010 IOTA EU-165', 'Y010'], ['iia sc-001', 'SC001']] as [string, string][]) {
  const s = sp(c); ok(s.sig === 'IIA' && s.refs[0]?.id === ref, `"${c}" → ${s.sig} ${s.refs[0]?.id}`);
}
const j = sp('JCC 1001 cq');
ok(j.sig === 'JCC' && j.refs[0].id === '1001', `JCC: ${j.sig} ${j.refs[0]?.id}`);
ok(sp('cq dx up 5').sig === 'DX', 'ordinary DX spot unchanged');
const both = normalizeSpothole({ dx_call: 'IK3PQH', freq: 7125000, time: 1766300000, comment: 'DTMBA I1078VE iota EU-131', activities: ['POTA'], activity_refs: [{ activity: 'POTA', id: 'IT-0001' }] })!;
ok(both.sig === 'POTA' && both.sigs.includes('DTMBA') && both.refs.length === 2, 'keeps its other program');
// Program filter: specific programs show only spots tagged with them.
const mk = (call: string, acts: string[], comment = '') => normalizeSpothole({ dx_call: call, freq: 14250000 + call.length, time: Date.now() / 1000, comment, mode: 'SSB', activities: acts })!;
const all = [mk('K1POTA', ['POTA']), mk('K2SOTA', ['SOTA']), mk('K3DX', []), mk('I4MUS', [], 'DTMBA I-1616 RM')];
const show = (sigs: string[], includeDx: boolean) => filterSpots(all, { sigs: new Set(sigs), includeDx, band: null, modes: new Set(), maxAgeMin: 30, hideQrt: false }, () => '20').map((s) => s.call).sort().join(',');
ok(show([], true) === 'I4MUS,K1POTA,K2SOTA,K3DX', `all programs + DX: ${show([], true)}`);
ok(show([], false) === 'I4MUS,K1POTA,K2SOTA', `all programs, no DX: ${show([], false)}`);
ok(show(['POTA'], true) === 'K1POTA', `POTA only, even with DX on: ${show(['POTA'], true)}`);
ok(show(['POTA', 'DX'], false) === 'K1POTA,K3DX', `POTA + DX picked: ${show(['POTA', 'DX'], false)}`);
ok(show(['DTMBA'], true) === 'I4MUS', `DTMBA only: ${show(['DTMBA'], true)}`);
console.log(fail ? `${fail} FAILED` : 'All program tests passed');
process.exit(fail ? 1 : 0);
