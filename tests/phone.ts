// Phone features: saying a call sign, offline map tiles for a trip.
import { bestCall, looksLikeCall, spokenToCall } from '../src/phonetic';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const eq = (a: string, b: string, m: string) => ok(a === b, `${m}: "${a}"`);
eq(spokenToCall('kilo seven sierra tango yankee'), 'K7STY', 'NATO phonetics');
eq(spokenToCall('Kilo 7 Sierra Tango Yankee'), 'K7STY', 'digits as numbers');
eq(spokenToCall('K7 STY'), 'K7STY', 'letters as written');
eq(spokenToCall('this is whiskey one alpha whiskey'), 'W1AW', 'filler words dropped');
eq(spokenToCall('november zero charlie alpha lima lima'), 'N0CALL', 'zero');
eq(spokenToCall('victor echo three x-ray yankee zulu'), 'VE3XYZ', 'x-ray');
eq(spokenToCall('kilo seven sierra tango yankee portable'), 'K7STY/P', 'portable');
eq(spokenToCall('whiskey six alpha'), 'W6A', 'a 1x1 special event call');
eq(spokenToCall('niner'), '', 'not a call');
eq(spokenToCall('the weather is nice'), '', 'not a call (unknown words)');
eq(bestCall(['kilo seven city tango yankee', 'kilo seven sierra tango yankee']), 'K7STY', 'picks the guess that makes a call');
ok(looksLikeCall('DL1ABC') && looksLikeCall('VP2V/K7STY') && !looksLikeCall('HELLO'), 'call sign shape');

import { tilesAlong, tilesFor } from '../src/tilemath';
const one = tilesAlong([{ lat: 33.45, lon: -112.07 }], 6, 12, 1);
ok(one.length === 7 * 9, `a point: 3×3 tiles at each of 7 zooms (${one.length})`);
const route = tilesAlong([{ lat: 33.45, lon: -112.07 }, { lat: 33.46, lon: -112.08 }, { lat: 34.54, lon: -112.47 }], 6, 12, 1);
ok(route.length > one.length && route.length < 3 * one.length && new Set(route.map((t) => `${t.z}/${t.x}/${t.y}`)).size === route.length, `a route: no repeats (${route.length})`);
ok(tilesFor({ n: 34, s: 33, e: -111, w: -112 }, 12, 12).length > 100, 'a box at zoom 12');
console.log(failed ? `${failed} FAILED` : 'All phone tests passed');
process.exit(failed ? 1 : 0);
