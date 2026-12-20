// Awards, POTA files, WSJT-X Decode packet.
import { writeFileSync } from 'node:fs';
import { computeAwards, forPark, gridBounds, potaFileName, potaGroups } from '../src/awards';
import { dxccOf, loadDxcc } from '../src/dxcc';
import { toAdifRecord, type Qso } from '../src/log/qso';
import { decode } from '../src/net/wsjtx';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
await loadDxcc();
const q = (call: string, t: string, extra: Partial<Qso> = {}): Qso => ({ id: call + t, call, timeOn: t, freqHz: 14_074_000, mode: 'FT8', rstSent: '-10', rstRcvd: '-10', myCall: 'K7STY', ...extra });
const log: Qso[] = [
  q('W1AW', '2026-11-01T10:00:00Z', { state: 'CT', grid: 'FN31pr' }),
  q('KH6ABC', '2026-11-02T10:00:00Z', { state: 'HI', grid: 'BL11' }),
  q('JA1XYZ', '2026-11-03T10:00:00Z', { grid: 'PM95', state: 'TO' }),
  q('N7PRK', '2026-11-04T10:00:00Z', { theirSig: 'POTA', theirRef: 'US-1061,US-0001', mode: 'CW', freqHz: 7_030_000 }),
  ...Array.from({ length: 10 }, (_, i) => q(`K${i}AA`, `2026-12-01T1${i}:00:00Z`, { myActs: [{ sig: 'POTA', ref: 'US-1061' }, { sig: 'POTA', ref: 'US-4571' }] })),
];
const a = computeAwards(log, dxccOf);
ok(a.states.size === 2 && a.states.has('CT') && a.states.has('HI') && !a.states.has('TO'), 'WAS counts US states only (Hawaii yes, a Japanese prefecture no)');
ok(a.dxcc.size === 3 && [...a.dxcc.values()].some((d) => d.name === 'Japan'), 'DXCC entities: USA, Hawaii, Japan');
ok(a.grids.size === 3 && a.grids.has('FN31'), 'grids to 4 characters');
ok(a.parksHunted.size === 2 && a.parksActivated.get('US-1061') === 1 && a.parksActivated.get('US-4571') === 1, 'parks hunted (n-fer split) and activated (10+ QSOs)');
ok(computeAwards(log, dxccOf, '40').qsos === 1 && computeAwards(log, dxccOf, '', 'CW').qsos === 1, 'band and mode filters');
const b = gridBounds('DM43');
ok(b[0][0] === 33 && b[0][1] === -112 && b[1][0] === 34 && b[1][1] === -110, 'grid bounds DM43');
const g = potaGroups(log);
ok(g.length === 2 && g.every((x) => x.qsos.length === 10 && x.date === '2026-12-01'), 'POTA groups per park per day');
ok(potaFileName('K7STY/P', 'US-1061', '2026-12-01') === 'K7STY_P@US-1061-20261201.adi', 'POTA file name');
const rec = toAdifRecord(forPark(g[0].qsos[0], 'US-4571'));
ok(/<MY_SIG_INFO:7>US-4571/.test(rec) && /<MY_POTA_REF:7>US-4571 /.test(rec) && !rec.includes('US-1061'), 'each park file carries only its own park');

// Decode packet: walk the QDataStream fields by hand.
const pkt = decode('DitDahDeck', { isNew: true, timeMs: 3_600_000, snr: -12, dt: 0.3, df: 1234, mode: '~', message: 'CQ K7STY DM43' });
const dv = new DataView(pkt.buffer);
let o = 0;
const u32 = () => { const v = dv.getUint32(o); o += 4; return v; };
const str = () => { const n = u32(); const t = new TextDecoder().decode(pkt.slice(o, o + n)); o += n; return t; };
ok(u32() === 0xadbccbda && u32() === 2 && u32() === 2 && str() === 'DitDahDeck', 'header: magic, schema 2, type 2 (Decode), id');
const isNew = pkt[o++]; const time = u32(); const snr = dv.getInt32(o); o += 4; const dt = dv.getFloat64(o); o += 8; const df = u32(); const mode = str(); const msg = str();
ok(isNew === 1 && time === 3_600_000 && snr === -12 && Math.abs(dt - 0.3) < 1e-9 && df === 1234 && mode === '~' && msg === 'CQ K7STY DM43', 'decode fields');
ok(o + 2 === pkt.length, 'low-confidence + off-air flags end the packet');
writeFileSync('/tmp/decode.bin', pkt);
console.log(failed ? `\n${failed} FAILED` : '\nAll awards tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
