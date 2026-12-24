// Protocol tests: WSJT-X UDP packets, ADIF, spot parsing.  Run: npx tsx tests/proto.ts
import { writeFileSync } from 'node:fs';
import * as W from '../src/net/wsjtx';
import { toAdifRecord, type Qso } from '../src/log/qso';
import { filterSpots, isQrt, normalizeHota, normalizeSpothole, rigModeForSpot } from '../src/spots/spots';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const t = new Date('2026-12-19T03:21:45.000Z');
const q: Qso = { id: 'x', timeOn: t.toISOString(), call: 'K7ABC', freqHz: 14_285_000, mode: 'SSB', submode: 'USB',
  rstSent: '59', rstRcvd: '57', theirSig: 'POTA', theirRef: 'US-0001', mySig: 'POTA', myRef: 'US-1234',
  myCall: 'N0CALL', myGrid: 'DM33', powerW: 50 };

// QSO Logged round trip
const pkt = W.qsoLogged('DitDahDeck', { timeOff: t, timeOn: t, dxCall: 'K7ABC', dxGrid: '', txHz: 14_285_000, mode: 'SSB',
  rstSent: '59', rstRcvd: '57', txPower: '50', comments: 'POTA US-0001', name: '', operatorCall: 'N0CALL', myCall: 'N0CALL',
  myGrid: 'DM33', exchSent: '', exchRcvd: '', propMode: '' });
const r = new W.Reader(pkt);
ok(r.u32() === W.MAGIC && r.u32() === 2 && r.u32() === 5 && r.utf8() === 'DitDahDeck', 'QSO Logged header');
ok(r.dateTime().getTime() === t.getTime(), 'QDateTime round-trips (UTC)');
ok(r.utf8() === 'K7ABC' && r.utf8() === '' && r.u64() === 14_285_000n && r.utf8() === 'SSB', 'call / grid / freq / mode');
for (const want of ['59', '57', '50', 'POTA US-0001', '']) if (r.utf8() !== want) ok(false, `field ${want}`);
ok(r.dateTime().getTime() === t.getTime(), 'time on');
ok(r.utf8() === 'N0CALL' && r.utf8() === 'N0CALL' && r.utf8() === 'DM33', 'operator / my call / my grid');
r.utf8(); r.utf8(); r.utf8();
ok(r.remaining === 0, 'no trailing bytes');

// Julian day sanity: 2000-01-01 = JD 2451545
const jd = new W.Reader(W.qsoLogged('x', { timeOff: new Date('2000-01-01T12:00:00Z'), timeOn: t, dxCall: '', dxGrid: '', txHz: 0, mode: '',
  rstSent: '', rstRcvd: '', txPower: '', comments: '', name: '', operatorCall: '', myCall: '', myGrid: '', exchSent: '', exchRcvd: '', propMode: '' }));
jd.u32(); jd.u32(); jd.u32(); jd.utf8();
ok(jd.i64() === 2451545n && jd.u32() === 43_200_000, 'Julian day 2451545 for 2000-01-01, noon = 43200000 ms');

// Logged ADIF
const adif = toAdifRecord(q);
ok(adif.includes('<CALL:5>K7ABC') && adif.includes('<QSO_DATE:8>20261219') && adif.includes('<TIME_ON:6>032145'), 'ADIF call/date/time');
ok(adif.includes('<BAND:3>20m') && adif.includes('<FREQ:9>14.285000') && adif.includes('<SUBMODE:3>USB'), 'ADIF band/freq/submode');
ok(adif.includes('<POTA_REF:7>US-0001') && adif.includes('<MY_POTA_REF:7>US-1234') && adif.includes('<MY_SIG_INFO:7>US-1234'), 'ADIF POTA refs');
ok(adif.trim().endsWith('<EOR>'), 'ADIF EOR');
const la = new W.Reader(W.loggedAdif('DitDahDeck', adif));
la.u32(); la.u32(); ok(la.u32() === 12, 'Logged ADIF type 12'); la.utf8(); ok(la.utf8() === adif, 'Logged ADIF payload');

// Heartbeat + status
const hb = new W.Reader(W.heartbeat('DitDahDeck', '0.2.0'));
hb.u32(); hb.u32(); ok(hb.u32() === 0 && hb.utf8() === 'DitDahDeck' && hb.u32() === 3 && hb.utf8() === '0.2.0', 'heartbeat');
const st = new W.Reader(W.status('DitDahDeck', { dialHz: 7_074_000, mode: 'FT8', dxCall: 'W1AW', report: '', txMode: 'FT8',
  txEnabled: false, transmitting: false, deCall: 'N0CALL', deGrid: 'DM33', dxGrid: '' }));
st.u32(); st.u32(); ok(st.u32() === 1 && st.utf8() === 'DitDahDeck' && st.u64() === 7_074_000n && st.utf8() === 'FT8' && st.utf8() === 'W1AW', 'status header fields');

// Spothole parsing (shape observed from the live API)
const sp = normalizeSpothole({ id: 'a', dx_call: 'K7ABC', freq: 14062000.0, mode: 'CW', sig: 'POTA',
  sig_refs: [{ id: 'US-0001', name: 'Acadia' }], time: Date.now() / 1000 - 60, comment: 'tnx', de_call: 'W1AW', source: 'POTA', from_skimmer: false, qrt: false });
ok(!!sp && sp.freqHz === 14_062_000 && sp.refs[0].id === 'US-0001' && sp.refs[0].name === 'Acadia', 'Spothole spot normalised');
const sp2 = normalizeSpothole({ dx_call: 'NF3R', freq: 3573000.0, mode: 'FT8', sig: null, sig_refs: [], time: Date.now() / 1000, from_skimmer: true });
ok(!!sp2 && sp2.sig === 'DX', 'non-xOTA spot is DX');
const f = filterSpots([sp!, sp2!], { sigs: new Set(), includeDx: false, band: null, modes: new Set(), maxAgeMin: 30, hideQrt: true }, () => '20');
ok(f.length === 1 && f[0].call === 'K7ABC', 'filter hides DX by default');
ok(rigModeForSpot({ ...sp!, mode: 'SSB', freqHz: 7_200_000 }) === 'LSB' && rigModeForSpot({ ...sp!, mode: 'SSB', freqHz: 14_300_000 }) === 'USB', 'sideband by band');

// HOTA (shape from cqhota.app/api-docs)
const h = normalizeHota({ id: 12345, callsign: 'YO3BEE', reference: 'RO-H0001', reference_name: 'Cetatea Râșnov', program: 'HOTA',
  freq_khz: 14285.0, band: '20m', mode: 'SSB', spotter: null, comment: 'activation valid, 73', created_at: '2026-08-29T14:32:11.234Z', ended: false });
ok(!!h && h.freqHz === 14_285_000 && h.sig === 'HOTA' && h.refs[0].id === 'RO-H0001' && h.refs[0].name === 'Cetatea Râșnov' && !h.qrt, 'HOTA spot normalised');
ok(h!.time === Date.parse('2026-08-29T14:32:11.234Z') && h!.spotter === 'YO3BEE', 'HOTA time + self-spot');
ok(['QRT', 'qrt 73', 'QRT!', 'QSY QRT 14300'].every(isQrt) && !['SQRT', 'QRTs', 'cqrt', 'myQRTsuffix'].some(isQrt), 'QRT word rule (HOTA examples)');

writeFileSync('/tmp/ditdahdeck-packets.bin.json', JSON.stringify({
  qso: Array.from(pkt), adif: Array.from(W.loggedAdif('DitDahDeck', adif)), hb: Array.from(W.heartbeat('DitDahDeck', '0.2.0')),
}));
console.log(failed ? `\n${failed} FAILED` : '\nAll protocol tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
