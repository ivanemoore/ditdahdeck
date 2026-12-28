// Band activity history (Filters → Keep): by time or by number of decodes. See docs/QA-TESTS.md.
import { bandTrim, DEFAULT_BAND_KEEP } from '../src/ft8/hunt';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const now = 1_000_000_000_000;
// 40 FT8 slots (10 minutes), oldest first, 20 decodes each.
const groups = Array.from({ length: 40 }, (_, i) => ({ slot: now - (40 - i) * 15_000, n: 20 }));
ok(DEFAULT_BAND_KEEP === 't5', 'default: the last 5 minutes');
ok(bandTrim(groups, 't5', now) === 20, '5 minutes keeps the last 20 slots');
ok(bandTrim(groups, 't2', now) === 32, '2 minutes keeps the last 8 slots');
ok(bandTrim(groups, 't30', now) === 0, '30 minutes keeps all 10 minutes');
ok(bandTrim(groups, 'l100', now) === 35, '100 decodes keeps the last 5 slots');
ok(bandTrim(groups, 'l1000', now) === 0, '1000 decodes keeps all 800');
ok(bandTrim([{ slot: now - 3_600_000, n: 500 }], 't1', now) === 0 && bandTrim([{ slot: now, n: 5000 }], 'l100', now) === 0, 'the newest slot always stays');
ok(bandTrim([], 't5', now) === 0, 'empty list');
console.log(fail ? `${fail} FAILED` : 'All band history tests passed');
process.exit(fail ? 1 : 0);
