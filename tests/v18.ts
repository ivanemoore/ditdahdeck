// 0.18: watch-list filter, check partial, offline buckets, pile-up queue parsing, Morse sound, activated parks import.
import { applyHide, defaultHide, type HideCtx } from '../src/spots/hide';
import { bucketize, checkPartial } from '../src/callsigns';
import { looksLikeCall, splitCalls } from '../src/activate';
import { morseTimings } from '../src/sounds';
import { parseActivatedParks } from '../src/alerts';
import { guessRadioDevice } from '../src/ft8/engine';
import type { Spot } from '../src/spots/spots';
import { modeKey, PROGRAMS, DATA_MODES, NOT_A_MODE } from '../src/spots/spots';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const sp = (call: string, extra: Partial<Spot> = {}): Spot => ({ id: call, call, freqHz: 14.25e6, mode: 'SSB', sig: 'POTA', sigs: ['POTA'], refs: [{ id: 'US-0001' }], time: Date.now(), comment: '', spotter: '', source: '', skimmer: false, qrt: false, ...extra });
const ctx: HideCtx = {
  workedCall: () => false, workedRef: () => false, workedGrid: () => false, gridOf: () => null, isDx: () => null,
  isEvent: (c) => c === 'W2P', isWatched: (s) => s.call === 'W1AW', bandOf: () => '20',
};
const list = [sp('W1AW'), sp('W2P'), sp('K7STY')];
ok(applyHide(list, { ...defaultHide(), watchOnly: true }, ctx).map((s) => s.call).join() === 'W1AW', 'Show Watch list only');
ok(applyHide(list, { ...defaultHide(), watchOnly: true, eventsOnly: true }, ctx).map((s) => s.call).join() === 'W1AW,W2P', 'watch + event: either one shows');
{
  const l2 = [sp('W1AW'), sp('N0NEW', { refs: [{ id: 'US-9999' }] }), sp('DX1A', { sig: 'DX', sigs: ['DX'], refs: [] })];
  const c2: HideCtx = { ...ctx, isNewPark: (s) => s.refs.some((r) => r.id === 'US-9999') };
  ok(applyHide(l2, { ...defaultHide(), newParks: true }, c2).map((s) => s.call).join() === 'N0NEW', 'Show parks I haven\'t worked');
  ok(applyHide(l2, { ...defaultHide(), p2pOnly: true }, c2).map((s) => s.call).join() === 'W1AW,N0NEW', 'Show other activators (no DX cluster spots)');
}
ok(PROGRAMS.includes('DXpedition') && PROGRAMS.includes('PARC') && PROGRAMS.includes('Satellite') && PROGRAMS.includes('Contest') && PROGRAMS.includes('QRP'), 'new programs');
ok(DATA_MODES.includes('JTTY') && !DATA_MODES.includes('DATA') && NOT_A_MODE.has('DATA') && modeKey('JTTY') === 'JTTY', 'JTTY listed, DATA is not a mode');
ok(['CONTESTIA', 'MFSK', 'DOMINO', 'THOR', 'MT63'].every((m) => DATA_MODES.includes(m)) && modeKey('Contestia') === 'CONTESTIA' && modeKey('DOMINOEX') === 'DOMINO' && modeKey('THOR16') === 'THOR' && modeKey('MFSK16') === 'MFSK' && modeKey('MT63-1KL') === 'MT63', 'fldigi modes in the spot filters');

const b = bucketize('K7STY|Ivan Moore|Chandler|AZ|85248\nW1AW|ARRL|Newington|CT|06111\nK7ABC|A B|X|AZ|85000\n');
ok(b.get('K7')?.length === 2 && b.get('W1')?.length === 1, 'database lines grouped by first two characters');
ok(checkPartial('7ST', ['K7STY', 'W7STX', 'N0CALL']).join() === 'K7STY,W7STX', 'check partial finds calls containing what you heard');
ok(checkPartial('K7', ['K7STY', 'AK7X']).join() === 'K7STY', 'two characters: prefix matches only');

ok(splitCalls('w1aw k7sty, n0call;ve3xyz').join() === 'W1AW,K7STY,N0CALL,VE3XYZ', 'typed calls split on spaces/commas');
ok(looksLikeCall('K7STY') && looksLikeCall('VE3/K7STY') && looksLikeCall('K7STY/P') && looksLikeCall('K7S?') && !looksLikeCall('HELLO'), 'callsign shape check');

const m = morseTimings('K', 20);
ok(m.length === 3 && Math.abs(m[0][1] - 0.18) < 1e-9 && Math.abs(m[1][1] - 0.06) < 1e-9, 'Morse K = dah dit dah at 20 wpm');

const act = parseActivatedParks('DX Entity,Location,HASC,Reference,Park Name,First QSO Date,Activations,QSOs\nUnited States,US-AZ,US-AZ,US-1061,"Lost Dutchman State Park, AZ",2025-01-04,3,62\nUnited States,US-AZ,US-AZ,US-0001,Acadia,2025-02-01,1,15\n');
ok(act['US-1061'] === 3 && act['US-0001'] === 1 && Object.keys(act).length === 2, 'pota.app activated parks CSV with counts (quoted commas OK)');
ok(Object.keys(parseActivatedParks('US-1234\nUS-5678')).length === 2, 'plain list of references');

const devs = [{ id: 'mic', label: 'MacBook Air Microphone' }, { id: 'ft', label: 'USB Audio CODEC' }, { id: 'dr', label: 'USB PnP Sound Device' }];
ok(guessRadioDevice(devs, 'g90') === 'dr' && guessRadioDevice(devs, 'ft710') === 'ft' && guessRadioDevice([devs[0]], 'g90') === undefined, 'radio audio guess depends on the radio (G90 → Digirig/PnP, FT-710 → CODEC)');
console.log(failed ? `\n${failed} FAILED` : '\nAll 0.18 tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
