import { diagReport, redact } from '../src/diag';
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const s = { myCall: 'K7STY', uploads: { qrzKey: 'ABCD-1234', clublogPassword: 'hunter2', clublogEmail: 'me@example.com', eqslPassword: '', qrzAuto: true },
  lookup: { qrzUser: 'K7STY', qrzPass: 'secret!' }, spotting: { tilesPin: '9876', hotaKey: 'zzz', comment: 'hi' }, profiles: [{ name: 'x', lotwKeyPassword: 'p' }] };
const r = redact(s);
const txt = JSON.stringify(r);
ok(!/ABCD|hunter2|example\.com|secret!|9876|zzz/.test(txt), 'secrets removed');
ok(r.uploads.qrzKey === '(set)' && r.uploads.eqslPassword === '(empty)', 'shows whether set');
ok(r.myCall === 'K7STY' && r.uploads.qrzAuto === true && r.spotting.comment === 'hi', 'everything else kept');
ok(JSON.stringify(r.profiles).includes('(set)'), 'nested arrays too');
const rep = diagReport({ version: '0.28.0', platform: 'electron', userAgent: 'UA', settings: s, radio: { connected: true }, audio: { inputs: ['USB Audio CODEC'], outputs: [] }, catLog: ['12:00 → FA;'], qsoCount: 5, importedCount: 2 },
  [{ t: '2026-12-20T00:00:00Z', where: 'uncaught', msg: 'boom' }]);
ok(rep.includes('boom') && rep.includes('USB Audio CODEC') && rep.includes('FA;') && !rep.includes('hunter2'), 'report contents');
console.log(fail ? `${fail} FAILED` : 'All diagnostics tests passed');
process.exit(fail ? 1 : 0);
