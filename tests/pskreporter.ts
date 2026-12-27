// PSK Reporter packets. See docs/QA-TESTS.md.
import { buildPacket } from '../src/net/pskreporter';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

// Found in review (Dec 2026): the receiver's callsign went up exactly as stored, so a lower-case call showed that way.
const p = buildPacket({ call: 'k7sty', grid: 'DM43cf', software: 'DitDahDeck test' }, [{ call: 'N0XYZ', grid: 'EM12', freqHz: 14075000, snr: -10, mode: 'FT8', time: 1_800_000_000 }], 1, 42);
const text = Buffer.from(p).toString('latin1');
ok(text.includes('K7STY') && !text.includes('k7sty'), 'receiver callsign in capitals');
ok(text.includes('N0XYZ'), 'heard station in the packet');

console.log(fail ? `${fail} FAILED` : 'All PSK Reporter tests passed');
process.exit(fail ? 1 : 0);
