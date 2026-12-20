// 0.19: World Radio League contact body, eQSL upload record.
import { eqslAdif, wrlContact } from '../src/net/uploads';
import type { Qso } from '../src/log/qso';
import { keyPattern, LineKeyer } from '../src/cwkey';
import { audioToRf, rfToAudio } from '../src/waterfall';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const q = { id: 'x', timeOn: '2026-12-19T21:30:15.000Z', call: 'w1aw', freqHz: 14074000, mode: 'FT8', rstSent: '-10', rstRcvd: '-12',
  myCall: 'K7STY', myGrid: 'DM43CF', grid: 'FN31', powerW: 50, theirSig: 'POTA', theirRef: 'US-0001', mySig: 'PARC', myRef: 'X-1' } as unknown as Qso;
const w = wrlContact(q, 'book-1');
ok(w.txPwr === '50' && typeof w.txPwr === 'string', 'WRL power sent as text');
ok(w.call === 'W1AW' && w.band === '20m' && w.mode === 'FT8' && w.freq === 14.074 && w.timestamp === '2026-12-19T21:30:15Z', 'WRL required fields');
ok(w.logbookId === 'book-1' && w.gridsquare === 'FN31' && w.myGridsquare === 'DM43CF', 'WRL logbook and grids');
ok(JSON.stringify(w.theirActivities) === '[{"ref":"US-0001","type":"POTA","isPrimary":true}]' && w.myActivities === undefined, 'WRL only sends POTA/SOTA/IOTA/WWFF activities');
ok(!('logbookId' in wrlContact(q)), 'no logbook = account default');
const e = eqslAdif({ user: 'k7sty', password: 'pw', nickname: 'Home' }, q);
ok(e.includes('<EQSL_USER:5>K7STY') && e.includes('<EQSL_PSWD:2>pw') && e.includes('<QSO_DATE:8>20261219') && e.includes('<TIME_ON:4>2130') && e.includes('<MODE:3>FT8')
  && e.includes('<BAND:3>20m') && e.includes('<APP_EQSL_QTH_NICKNAME:4>Home') && e.trim().endsWith('<EOR>'), 'eQSL upload record');
const pat = keyPattern('AB E', 20); // dit 60 ms
ok(JSON.stringify(pat) === JSON.stringify([60, 60, 180, 180, 180, 60, 60, 60, 60, 60, 60, 420, 60]), 'CW key pattern: element, letter and word spacing');
{
  const evs: [boolean, number][] = []; const t0 = performance.now();
  const k = new LineKeyer({ label: 't', open: async () => {}, close: async () => {}, set: async (on) => { evs.push([on, performance.now() - t0]); } });
  await k.send('EE', 40); // dit 30 ms: down 30, up 90, down 30
  const downs = evs.filter((e) => e[0]).length;
  const span = evs[evs.length - 1][1] - evs[0][1];
  ok(downs === 2 && !evs[evs.length - 1][0] && span > 140 && span < 220, `line keyer timing (${Math.round(span)} ms for E E at 40 wpm)`);
}
ok(audioToRf(14042000, 'CW', 600, 600) === 14042000 && audioToRf(14042000, 'CW', 800, 600) === 14042200 && audioToRf(14042000, 'CW-R', 800, 600) === 14041800, 'CW waterfall: the pitch is the dial frequency');
ok(rfToAudio(14042000, 'CW', 14042200, 600) === 800 && audioToRf(14074000, 'DATA-U', 1500, 600) === 14075500, 'CW pitch only shifts CW');
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('All 0.19 tests passed');
