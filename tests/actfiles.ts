import { activationFile, activationGroups, activationOutings, sotaCsv } from '../src/actfiles';
import type { Qso } from '../src/log/qso';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const q = (call: string, t: string, hz: number, mode: string, acts: { sig: string; ref: string }[], extra: Partial<Qso> = {}) =>
  ({ id: call + t, call, timeOn: t, freqHz: hz, mode, rstSent: '599', rstRcvd: '579', myCall: 'K7STY', myActs: acts, ...extra }) as unknown as Qso;
const log = [
  q('W1AW', '2026-12-19T18:01:00Z', 14062000, 'CW', [{ sig: 'SOTA', ref: 'W7A/AW-001' }, { sig: 'POTA', ref: 'US-1061' }]),
  q('N0CALL', '2026-12-19T18:05:00Z', 14285000, 'USB', [{ sig: 'SOTA', ref: 'W7A/AW-001' }, { sig: 'POTA', ref: 'US-1061' }], { theirSig: 'SOTA', theirRef: 'W6/CT-001' }),
  q('KD7S', '2026-12-19T18:09:00Z', 7030000, 'CW', [{ sig: 'WWFF', ref: 'KFF-1061' }]),
];
const g = activationGroups(log);
ok(g.length === 3 && g.some((x) => x.sig === 'SOTA' && x.qsos.length === 2), 'one group per programme/ref/day');
const sota = g.find((x) => x.sig === 'SOTA')!;
const csv = sotaCsv(sota, 'K7STY').trim().split('\r\n');
ok(csv[0] === 'V2,K7STY,W7A/AW-001,19/12/26,1801,14.062MHz,CW,W1AW,,', `SOTA CSV V2 row: ${csv[0]}`);
ok(csv[1].startsWith('V2,K7STY,W7A/AW-001,19/12/26,1805,14.285MHz,SSB,N0CALL,W6/CT-001'), 'SOTA S2S and SSB');
const fs = activationFile(sota, 'K7STY', '1');
ok(fs.name === 'K7STY_W7A_AW-001_20261219.csv', `SOTA file name ${fs.name}`);
const fp = activationFile(g.find((x) => x.sig === 'POTA')!, 'K7STY', '1');
ok(fp.name === 'K7STY@US-1061-20261219.adi' && fp.text.includes('<MY_POTA_REF:7>US-1061') && !fp.text.includes('MY_SOTA_REF'), 'POTA file has only the park');
const fw = activationFile(g.find((x) => x.sig === 'WWFF')!, 'K7STY', '1');
ok(fw.name === 'K7STY@KFF-1061 20261219.adi' && fw.text.includes('<MY_WWFF_REF:8>KFF-1061') && fw.text.includes('<MY_SIG:4>WWFF'), 'WWFF file name and fields');
// Outings: an evening activation across 00:00 UTC is one; a second visit the same day is another.
const P = [{ sig: 'POTA', ref: 'US-0001' }];
const night = [q('A1', '2026-12-20T23:40:00Z', 14074000, 'FT8', P), q('A2', '2026-12-21T00:20:00Z', 14074000, 'FT8', P), q('A3', '2026-12-21T01:05:00Z', 14074000, 'FT8', P),
  q('A4', '2026-12-21T18:00:00Z', 14074000, 'FT8', P), q('A5', '2026-12-21T18:30:00Z', 14074000, 'FT8', P)];
const byDay = activationGroups(night), byOuting = activationOutings(night);
ok(byDay.length === 2 && byDay.some((x) => x.qsos.length === 4), 'by UTC day: Dec 20 (1) and Dec 21 (4)');
ok(byOuting.length === 2 && byOuting.find((x) => x.date === '2026-12-20')?.qsos.length === 3 && byOuting[0].qsos.length === 2, 'by outing: the night (3, across midnight) and the next afternoon (2)');
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All activation file tests passed');
