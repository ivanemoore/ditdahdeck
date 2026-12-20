// PSK Reporter packet layout, alerts and park list parsing.
import { Alerter, alertReason, defaultAlerts, parseParkList } from '../src/alerts';
import { buildPacket, parsePskReports, parseRbnSpots } from '../src/net/pskreporter';
import type { Spot } from '../src/spots/spots';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };

const pkt = buildPacket({ call: 'K7STY', grid: 'DM43cf', software: 'DitDahDeck 1' }, [
  { call: 'W1AW', grid: 'FN31', freqHz: 14075500, snr: -12, mode: 'FT8', time: 1_800_000_000_000 },
  { call: 'JA1XYZ', freqHz: 14076000, snr: 3, mode: 'FT8', time: 1_800_000_000_000 },
], 7, 0x12345678);
const dv = new DataView(pkt.buffer);
ok(dv.getUint16(0) === 10 && dv.getUint16(2) === pkt.length, 'IPFIX header: version 10, total length');
ok(dv.getUint32(8) === 7 && dv.getUint32(12) === 0x12345678, 'sequence + observation id');
// Walk the sets: lengths must chain exactly to the end, and data sets be 4-byte aligned.
let off = 16; const sets: number[] = [];
while (off < pkt.length) { const id = dv.getUint16(off), len = dv.getUint16(off + 2); sets.push(id); if (len < 4) break; ok(len % 4 === 0, `set 0x${id.toString(16)} length ${len} is a multiple of 4`); off += len; }
ok(off === pkt.length && sets.join(',') === [3, 2, 0x9992, 0x9993].join(','), 'sets: options template, template, receiver data, sender data');
const txt = new TextDecoder().decode(pkt);
ok(txt.includes('W1AW') && txt.includes('FN31') && txt.includes('DitDahDeck 1'), 'records carry calls, grid, software');

const xml = `<?xml version="1.0"?><receptionReports><receptionReport receiverCallsign="W3LPL" receiverLocator="FM19la" senderCallsign="K7STY" frequency="14075123" flowStartSeconds="1800000000" mode="FT8" sNR="-7" /></receptionReports>`;
const pr = parsePskReports(xml);
ok(pr.length === 1 && pr[0].call === 'W3LPL' && pr[0].snr === -7 && Math.abs(pr[0].lat - 39.5) < 1, 'PSK Reporter query XML');
const rbn = parseRbnSpots([{ dx_call: 'K7STY', de_call: 'KM3T', de_latitude: 42.7, de_longitude: -71.5, comment: 'CW 18 dB 22 WPM CQ', freq: 14040000, mode: 'CW', time: 1 },
  { dx_call: 'K7STYX', de_call: 'X', de_latitude: 1, de_longitude: 1 }], 'K7STY');
ok(rbn.length === 1 && rbn[0].snr === 18 && rbn[0].call === 'KM3T', 'RBN spots via Spothole, exact call only');

const sp = (call: string, sig: string, ref: string): Spot => ({ id: call + ref, call, freqHz: 14062000, mode: 'CW', sig, sigs: [sig], refs: ref ? [{ id: ref }] : [], time: Date.now(), comment: '', spotter: '', source: '', skimmer: false, qrt: false });
const a = { ...defaultAlerts(), calls: ['3Y*'], refs: ['W7A/*'], newPark: true };
const ctx = { newDxcc: () => false, newPark: (r: string) => r !== 'US-1061' };
ok(alertReason(sp('3Y0J', 'DX', ''), a, ctx).startsWith('Watched call'), 'watch call with wildcard');
ok(alertReason(sp('K7ABC', 'SOTA', 'W7A/MN-001'), a, ctx).startsWith('Watched ref'), 'watch ref with wildcard');
ok(alertReason(sp('N7A', 'POTA', 'US-0001'), a, ctx) === 'New park US-0001' && alertReason(sp('N7B', 'POTA', 'US-1061'), a, ctx) === '', 'new park');
const al = new Alerter();
ok(al.check([sp('3Y0J', 'DX', '')], a, ctx, () => '20').length === 1 && al.check([sp('3Y0J', 'DX', '')], a, ctx, () => '20').length === 0, 'alerts once per hour per call/ref/band');
ok(parseParkList('DX Entity,Reference\nUSA,US-1061\nUSA,"US-12345"\nVE,VE-0001').join() === 'US-1061,US-12345,VE-0001', 'park list from CSV');
console.log(failed ? `\n${failed} FAILED` : '\nAll hunting tests passed');
(globalThis as any).process.exit(failed ? 1 : 0);
