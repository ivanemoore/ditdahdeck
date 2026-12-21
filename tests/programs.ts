import { normalizeSpothole, PROGRAMS } from '../src/spots/spots';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const sp = (comment: string) => normalizeSpothole({ dx_call: 'I0TEST', freq: 7065000, time: 1766300000, comment, mode: 'SSB' })!;
ok(PROGRAMS.includes('DTMBA') && PROGRAMS.includes('JCC'), 'in the Programs list');
const cases: [string, string][] = [
  ['DTMBA I-1616 RM', 'I-1616 RM'], ['DTMBA-I 889VE +I 063', 'I-0889 VE'], ['DTMBA - I- 1561 RM +I 063', 'I-1561 RM'],
  ['DTMBA 1142RM', 'I-1142 RM'], ['DTMBA I1021VE QSY 20m', 'I-1021 VE'], ['Dtmba I 138ra', 'I-0138 RA'], ['DTMBA I-0087MS CIAO', 'I-0087 MS'],
];
for (const [c, ref] of cases) { const s = sp(c); ok(s.sig === 'DTMBA' && s.refs[0]?.id === ref && !s.sigs.includes('DX'), `"${c}" → ${s.sig} ${s.refs[0]?.id}`); }
const j = sp('JCC 1001 cq');
ok(j.sig === 'JCC' && j.refs[0].id === '1001', `JCC: ${j.sig} ${j.refs[0]?.id}`);
ok(sp('cq dx up 5').sig === 'DX', 'ordinary DX spot unchanged');
const both = normalizeSpothole({ dx_call: 'IK3PQH', freq: 7125000, time: 1766300000, comment: 'DTMBA I1078VE iota EU-131', activities: ['POTA'], activity_refs: [{ activity: 'POTA', id: 'IT-0001' }] })!;
ok(both.sig === 'POTA' && both.sigs.includes('DTMBA') && both.refs.length === 2, 'keeps its other program');
console.log(fail ? `${fail} FAILED` : 'All program tests passed');
process.exit(fail ? 1 : 0);
