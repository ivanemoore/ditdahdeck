import { sayCall, spotSpeech } from '../src/speak';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
ok(sayCall('N0ABC/P') === 'N 0 A B C stroke P', sayCall('N0ABC/P'));
ok(sayCall('K7S', true) === 'KILO 7 SIERRA', 'phonetics');
const sp = { id: '1', call: 'N0ABC', freqHz: 14_062_000, mode: 'CW', sig: 'POTA', sigs: ['POTA'], refs: [{ id: 'US-0262' }], time: 0, comment: '', spotter: '', source: '', skimmer: false, qrt: false } as never;
const t = spotSpeech(sp, '20');
ok(t === 'N 0 A B C, park US 0 2 6 2, 20 meters, C W', t);
if (failed) process.exit(1);
