// Companion app messages (WSJT-X Logged ADIF / Status, JS8Call LOG.QSO).
import { parseJs8, parseWsjtx } from '../src/net/companion';
import { status, MAGIC } from '../src/net/wsjtx';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const st = parseWsjtx(status('WSJT-X', { dialHz: 14_080_000, mode: 'JTTY', dxCall: 'K1ABC', report: '', txMode: 'JTTY', txEnabled: false, transmitting: true, deCall: 'K7STY', deGrid: 'DM43', dxGrid: '' }));
ok(st?.kind === 'status' && st.dialHz === 14_080_000 && st.mode === 'JTTY' && st.dxCall === 'K1ABC' && st.transmitting, 'WSJT-X status');

const adif = '<call:5>K1ABC <gridsquare:4>FN42 <mode:4>MFSK <submode:4>JTTY <rst_sent:3>-10 <rst_rcvd:3>-12 <qso_date:8>20261219 <time_on:6>183015 <freq:9>14.081500 <band:3>20m <station_callsign:5>K7STY <my_gridsquare:4>DM43 <eor>';
const enc = new TextEncoder();
const parts: number[] = [];
const u32 = (v: number) => parts.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const str = (s: string) => { const b = enc.encode(s); u32(b.length); parts.push(...b); };
u32(MAGIC); u32(2); u32(12); str('WSJT-X'); str(adif);
const lg = parseWsjtx(new Uint8Array(parts));
ok(lg?.kind === 'qso' && lg.qso.call === 'K1ABC' && lg.qso.mode === 'JTTY' && lg.qso.freqHz === 14_081_500 && lg.qso.grid === 'FN42' && lg.qso.timeOn === '2026-12-19T18:30:15Z', 'WSJT-X Logged ADIF (JTTY)');

const js = parseJs8(enc.encode(JSON.stringify({ type: 'LOG.QSO', value: '', params: { CALL: 'w1aw', GRID: 'FN31', FREQ: 7079500, DIAL: 7078000, MODE: 'MFSK', SUBMODE: 'JS8', 'RPT.SENT': '-05', 'RPT.RECVD': '+02', 'UTC.ON': Date.UTC(2026, 11, 19, 1, 2, 3), 'STATION.CALLSIGN': 'K7STY' } })));
ok(js?.kind === 'qso' && js.qso.call === 'W1AW' && js.qso.mode === 'JS8' && js.qso.freqHz === 7_079_500 && js.qso.timeOn === '2026-12-19T01:02:03Z', 'JS8Call LOG.QSO');
ok(parseJs8(enc.encode('not json')) === null && parseWsjtx(new Uint8Array(20)) === null, 'ignores junk');
console.log(failed ? `\n${failed} FAILED` : '\nAll companion tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
