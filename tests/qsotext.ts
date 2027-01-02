import { detailsFrom, isCall, sendersIn } from '../src/digi/qsotext';
import { wsprnetBodies, WSPRNET_URL } from '../src/net/wsprnet';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
ok(isCall('K7STY') && isCall('W1AW') && isCall('VE3/K7STY') && isCall('K7STY/P') && isCall('3D2AA'), 'calls');
ok(!isCall('599') && !isCall('DM43') && !isCall('HELLO') && !isCall('73'), 'not calls');
ok(sendersIn('CQ CQ DE W7RTY W7RTY PSE K').join() === 'W7RTY', `CQ sender: ${sendersIn('CQ CQ DE W7RTY W7RTY PSE K')}`);
ok(sendersIn('K7STY DE N7OLV ur 599').join() === 'N7OLV', 'reply sender');
ok(sendersIn('the DE 599 thing').length === 0, 'no false sender');
const d = detailsFrom('K7STY DE N7OLV GM OM TNX CALL UR RST 579 579 NAME IS BOB BOB QTH PHOENIX, AZ GRID DM33 HW? K7STY DE N7OLV KN');
ok(d.rst === '579', `rst ${d.rst}`); ok(d.name === 'BOB', `name ${d.name}`); ok(d.qth === 'PHOENIX', `qth ${d.qth}`); ok(d.grid === 'DM33', `grid ${d.grid}`);
ok(detailsFrom('ur 599 599 op hr jim').name === 'JIM' && detailsFrom('ur 599 599 op hr jim').rst === '599', 'short form');
const b = wsprnetBodies({ call: 'k7sty', grid: 'DM43cf', version: 'DitDahDeck 0.28.0' }, 14_095_600, Date.UTC(2026, 11, 20, 6, 30), [{ call: 'W1AW', grid: 'FN31', dbm: 30, snr: -21, dt: 0.3, freqHz: 14_097_090, drift: 0 }]);
const q = new URLSearchParams(b[0]);
ok(q.get('function') === 'wspr' && q.get('date') === '261220' && q.get('time') === '0630', 'date/time');
ok(q.get('tqrg') === '14.097090' && q.get('rqrg') === '14.095600' && q.get('rcall') === 'K7STY' && q.get('rgrid') === 'DM43CF', 'freqs and receiver');
ok(q.get('sig') === '-21' && q.get('dt') === '0.3' && q.get('tcall') === 'W1AW' && q.get('dbm') === '30' && q.get('mode') === '2', 'spot fields');
const st = new URLSearchParams(wsprnetBodies({ call: 'K7STY', grid: 'DM43', version: 'x' }, 14_095_600, 0, [])[0]);
ok(st.get('function') === 'wsprstat' && st.get('tpct') === '0', 'status report when nothing heard');
{
  const two = wsprnetBodies({ call: 'K7STY', grid: 'DM43', version: 'x' }, 14_095_600, 0, [{ call: '', grid: 'FN31PR', dbm: 30, snr: -20, dt: 0, freqHz: 1, drift: 0, type: 3 }, { call: 'PJ4/K1ABC', grid: '', dbm: 23, snr: -20, dt: 0, freqHz: 1, drift: 0, type: 2 }]);
  ok(two.length === 1 && new URLSearchParams(two[0]).get('tcall') === 'PJ4/K1ABC', 'WSPRnet: a Type 3 with no known call is left out');
}
console.log(fail ? `${fail} FAILED` : 'All QSO-text and WSPRnet tests passed');

// The desktop app refuses plain-http requests ("Only https URLs are allowed"), so every address the app posts to or
// fetches from must be https. WSPRnet reports failed every cycle on http (seen in diagnostics, 2027-01-02).
ok(WSPRNET_URL.startsWith('https://'), 'WSPRnet reports go to an https address');
{
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) ? [p] : []; });
  const bad = walk('src').flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /URL\s*=\s*['"`]http:\/\/(?!localhost|127\.)/.test(l)).map((l) => `${f}: ${l.trim()}`));
  ok(!bad.length, `no endpoint constant uses plain http${bad.length ? ': ' + bad.join(' | ') : ''}`);
}
process.exit(fail ? 1 : 0);
