// A QSO with a station on several programs at once (PARC and POTA): each reference counts for its own program.
// Found by K7STY (Dec 2026): KG5EHL logged as "PARC US-MS-2539,US-2539" still showed NEW PARK for POTA US-2539.
// See docs/QA-TESTS.md.
import { isNewRef, spotActs, theirActs, workedRefs } from '../src/refs/newref';
import { toAdifRecord, type Qso } from '../src/log/qso';
import { adifToQso, parseAdif } from '../src/log/adif';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };

// The QSO as beta.5 logged it: one program, every reference.
const old: Qso = { id: 'a', timeOn: '2026-12-28T04:09:00Z', call: 'KG5EHL', freqHz: 7_075_600, mode: 'FT8', rstSent: '-12', rstRcvd: '-21', theirSig: 'PARC', theirRef: 'US-MS-2539,US-2539' };
const acts = theirActs(old);
ok(JSON.stringify(acts) === JSON.stringify([{ sig: 'PARC', ref: 'US-MS-2539' }, { sig: 'POTA', ref: 'US-2539' }]), `older log: each reference gets its program (${JSON.stringify(acts)})`);
const worked = workedRefs([old]);
const ctx = { worked, haveLog: true };
ok(!isNewRef('US-2539', 'POTA', ctx), 'US-2539 is no longer a NEW PARK for POTA');
ok(!isNewRef('US-MS-2539', 'PARC', ctx), 'US-MS-2539 is worked for PARC');
ok(isNewRef('US-0001', 'POTA', ctx), 'another park is still new');

// Programs with no reference format of their own keep their references (LLOTA's look like POTA's).
ok(theirActs({ theirSig: 'LLOTA', theirRef: 'US-0042' })[0].sig === 'LLOTA', 'LLOTA US-0042 stays LLOTA');
ok(theirActs({ theirSig: 'POTA', theirRef: 'US-1061,KFF-1061' })[1].sig === 'WWFF', 'a WWFF reference logged under POTA counts for WWFF');
ok(theirActs({ theirRef: 'US-1061' })[0].sig === 'POTA', 'no program: POTA, as before');

// Logged from a spot on two programs: stored with each reference's own program.
const sp = { sig: 'PARC', refs: [{ id: 'US-MS-2539', sig: 'PARC' }, { id: 'US-2539', sig: 'POTA' }] };
const q: Qso = { ...old, theirActs: spotActs(sp) };
ok(theirActs(q).length === 2 && theirActs(q)[1].sig === 'POTA', 'spot programs kept per reference');

// ADIF: POTA_REF carries the POTA park, SIG/SIG_INFO the PARC one; reading it back keeps both.
const rec = toAdifRecord(q);
ok(/<POTA_REF:7>US-2539/.test(rec) && /<SIG:4>PARC/.test(rec) && /<SIG_INFO:10>US-MS-2539/.test(rec), `ADIF has POTA_REF and SIG=PARC (${rec.match(/<SIG[^<]*|<POTA_REF[^<]*/g)?.join(' ')})`);
const back = adifToQso(parseAdif(`<EOH>${rec}`)[0])!;
ok(!!back && !isNewRef('US-2539', 'POTA', { worked: workedRefs([back]), haveLog: true }) && !isNewRef('US-MS-2539', 'PARC', { worked: workedRefs([back]), haveLog: true }), 'imported back, both references count');
// A plain one-program QSO writes what it always did.
const plain = toAdifRecord({ ...old, theirSig: 'POTA', theirRef: 'US-1061', theirActs: undefined });
ok(/<SIG:4>POTA/.test(plain) && /<SIG_INFO:7>US-1061/.test(plain) && /<POTA_REF:7>US-1061/.test(plain), 'single program ADIF unchanged');

console.log(fail ? `${fail} FAILED` : 'All their-references tests passed');
process.exit(fail ? 1 : 0);
