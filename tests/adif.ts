// ADIF import + FT4 ADIF output.
import { adifToQso, parseAdif } from '../src/log/adif';
import { toAdifRecord, type Qso } from '../src/log/qso';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const text = `Exported by Ham2K PoLo
<ADIF_VER:5>3.1.4 <PROGRAMID:4>PoLo <EOH>
<CALL:4>W1AW <QSO_DATE:8>20261101 <TIME_ON:4>2015 <FREQ:9>14.074000 <BAND:3>20m <MODE:3>FT8 <RST_SENT:3>-10 <RST_RCVD:3>-12 <GRIDSQUARE:4>FN31 <COUNTRY:13>United States <EOR>
<call:6>JA1XYZ <qso_date:8>20261102 <time_on:6>031500 <band:3>40m <mode:4>MFSK <submode:3>FT4 <dxcc:3>339 <eor>
<CALL:5>N7PRK <QSO_DATE:8>20261103 <TIME_ON:4>1700 <FREQ:5>7.230 <MODE:3>SSB <SUBMODE:3>LSB <SIG:4>POTA <SIG_INFO:7>US-1061 <NAME:8>José Ü <EOR>
<CALL:4>K1AB <QSO_DATE:8>20261104 <TIME_ON:4>1700 <BAND:3>20m <MODE:2>CW <NAME:4>Zoë <QTH:5>Paris <EOR>
<CALL:4>XX1X <EOR>`;
const recs = parseAdif(text);
ok(recs.length === 5, 'parses records after the header, any case');
const q = recs.map(adifToQso).filter((x): x is Qso => !!x);
ok(q.length === 4, 'drops records without a date');
ok(q[0].call === 'W1AW' && q[0].freqHz === 14_074_000 && q[0].timeOn === '2026-11-01T20:15:00Z' && q[0].grid === 'FN31', 'call, freq, time, grid');
ok(q[1].mode === 'FT4' && q[1].freqHz === 7_000_000 && q[1].dxcc === 339, 'MFSK/FT4 submode, band-only frequency, DXCC');
ok(q[2].theirSig === 'POTA' && q[2].theirRef === 'US-1061' && q[2].name === 'José Ü' && q[2].submode === 'LSB', 'SIG/SIG_INFO and UTF-8 lengths');
ok(q[3].name === 'Zoë' && q[3].qth === 'Paris', 'character-counted lengths too');
ok(/<MODE:4>MFSK <SUBMODE:3>FT4/.test(toAdifRecord({ ...q[1], myCall: 'K7STY' })), 'FT4 written as MFSK/FT4');
console.log(failed ? `\n${failed} FAILED` : '\nAll ADIF tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
