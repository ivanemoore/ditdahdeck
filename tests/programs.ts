import { filterSpots, normalizeSpothole, PROGRAMS } from '../src/spots/spots';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const sp = (comment: string) => normalizeSpothole({ dx_call: 'I0TEST', freq: 7065000, time: 1766300000, comment, mode: 'SSB' })!;
ok(PROGRAMS.includes('DTMBA') && PROGRAMS.includes('JCC') && PROGRAMS.includes('DFCF') && PROGRAMS.includes('IIA') && PROGRAMS.includes('USI') && PROGRAMS.includes('Towers'), 'in the Programs list');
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
// USI (US Islands): from a cluster comment, and as Spothole sends it; kept as state + number.
for (const [c, ref] of [['USI ME015S Monhegan', 'ME015'], ['usi nc-001', 'NC001'], ['POTA US-1234 USI FL492S', 'FL492']] as [string, string][]) {
  const s = sp(c); ok(s.sigs.includes('USI') && s.refs.some((r) => r.sig === 'USI' && r.id === ref), `"${c}" → USI ${s.refs.find((r) => r.sig === 'USI')?.id}`);
}
{
  const s = normalizeSpothole({ dx_call: 'K7STY', freq: 14255000, time: 1766300000, comment: '', mode: 'SSB', activities: ['USI'], activity_refs: [{ activity: 'USI', id: 'ME-015S' }] })!;
  ok(s.sig === 'USI' && s.refs[0].id === 'ME015', `Spothole's USI spot: ${s.sig} ${s.refs[0]?.id}`);
  const { canonRef } = await import('../src/programs');
  ok(canonRef('USI', 'me015s') === 'ME015' && canonRef('USI', 'TX-10') === 'TX010' && canonRef('POTA', 'us-1') === 'US-1', 'canonRef: USI as state + 3 digits');
  const { isNewRef, workedRefs, newRefLabel } = await import('../src/refs/newref');
  const w = workedRefs([{ theirSig: 'USI', theirRef: 'ME015S' }]);
  ok(!isNewRef('ME015', 'USI', { worked: w, haveLog: true }) && isNewRef('ME016S', 'USI', { worked: w, haveLog: true }) && newRefLabel('USI') === 'NEW ISLAND', 'USI: worked ME015S counts for ME015; ME016 is a NEW ISLAND');
}
// Towers on the Air: Spothole's "Towers", a cluster comment, ADIF MY_SIG/SIG "TOTA" both ways (a grid square stays Tiles).
{
  const t = normalizeSpothole({ dx_call: 'OK1TRA', freq: 7032000, time: 1766300000, comment: '', mode: 'CW', activities: ['Towers'], activity_refs: [{ activity: 'Towers', id: 'OKR-1320' }] })!;
  ok(t.sig === 'Towers' && t.refs[0].id === 'OKR-1320', `Spothole's Towers spot: ${t.sig} ${t.refs[0]?.id}`);
  const c = sp('TOTA OKR-1320 rozhledna');
  ok(c.sigs.includes('Towers') && c.refs.some((r) => r.sig === 'Towers' && r.id === 'OKR-1320'), `"TOTA OKR-1320" → Towers ${c.refs.find((r) => r.sig === 'Towers')?.id}`);
  ok(!sp('UP 2 OKR-1320').sigs.includes('Towers'), 'a bare reference needs TOTA in the comment');
  const { canonSig } = await import('../src/programs');
  ok(canonSig('TOTA', 'OKR-1320') === 'Towers' && canonSig('TOTA', 'DM43cf') === 'Tiles' && canonSig('TOTA') === 'Tiles' && canonSig('towers') === 'Towers', 'TOTA: Towers with a tower reference, Tiles otherwise');
  const { toAdifRecord } = await import('../src/log/qso');
  const { parseAdif, adifToQso } = await import('../src/log/adif');
  const rec = toAdifRecord({ id: 'x', timeOn: '2026-12-31T10:00:00Z', call: 'OK2IH', freqHz: 7032000, mode: 'CW', rstSent: '599', rstRcvd: '599', myCall: 'K7STY', myActs: [{ sig: 'POTA', ref: 'CZ-0001' }, { sig: 'Towers', ref: 'OKR-1320' }], theirSig: 'Towers', theirRef: 'OKR-0001' } as never);
  ok(/<MY_SIG:4>TOTA /.test(rec) && /<MY_SIG_INFO:8>OKR-1320 /.test(rec) && /<SIG:4>TOTA /.test(rec), `ADIF: MY_SIG TOTA with the tower, SIG TOTA (${rec.match(/<MY_SIG[^>]*>[^ ]*|<SIG:[^>]*>[^ ]*/g)?.join(' ')})`);
  const back = adifToQso(parseAdif(`<CALL:5>OK2IH<QSO_DATE:8>20261231<TIME_ON:4>1000<FREQ:5>7.032<MODE:2>CW<MY_SIG:4>TOTA<MY_SIG_INFO:8>OKR-1320<SIG:4>TOTA<SIG_INFO:6>DM43cf<EOR>`)[0])!;
  ok(back.mySig === 'Towers' && back.theirSig === 'Tiles', `ADIF import: MY_SIG TOTA + tower → Towers, SIG TOTA + grid → Tiles (${back.mySig}, ${back.theirSig})`);
}
// WLOTA, ARLHS, WCA, BOTA, PPOTA: in the list; lighthouse numbers written one way; NEW LIGHTHOUSE / CASTLE / PUEBLO.
{
  ok(['WLOTA', 'ARLHS', 'WCA', 'BOTA', 'PPOTA'].every((p) => PROGRAMS.includes(p)), 'WLOTA, ARLHS, WCA, BOTA and PPOTA in the Programs list');
  const a = normalizeSpothole({ dx_call: 'N6AUX', freq: 14250000, time: 1766300000, comment: '', mode: 'SSB', activities: ['ARLHS', 'WLOTA'], activity_refs: [{ activity: 'ARLHS', id: 'USA-640' }, { activity: 'WLOTA', id: '1087' }] })!;
  ok(a.refs[0].id === 'USA 640' && a.refs[1].id === 'LH-1087', `Spothole lighthouses: ${a.refs.map((r) => r.id).join(', ')}`);
  const { isNewRef, workedRefs, newRefLabel } = await import('../src/refs/newref');
  const w = workedRefs([{ theirSig: 'ARLHS', theirRef: 'USA 640' }, { theirSig: 'WLOTA', theirRef: 'LH 1087' }]);
  const c = { worked: w, haveLog: true };
  ok(!isNewRef('USA-640', 'ARLHS', c) && !isNewRef('USA 640', 'ARLHS', c) && !isNewRef('1087', 'WLOTA', c) && isNewRef('USA-641', 'ARLHS', c) && isNewRef('ON-00040', 'WCA', c) && isNewRef('PPAR-0319', 'PPOTA', c), 'worked lighthouses count however they were written; others are new');
  ok(newRefLabel('ARLHS') === 'NEW LIGHTHOUSE' && newRefLabel('WCA') === 'NEW CASTLE' && newRefLabel('PPOTA') === 'NEW PUEBLO', 'their tags');
  ok(!isNewRef('My Beach', 'BOTA', c), 'BOTA has no references to collect (beaches give a code instead)');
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
