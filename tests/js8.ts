// Built-in JS8: the codec (CRC-12, LDPC, tones), the decoder on synthetic signals in noise, and the message layer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COSTAS, crc12, js8Audio, Js8Decoder, js8Encode, JS8_SUBMODES } from '../src/digi/js8/js8';
import { buildMessageFrames, checksum16, jscCompress, jscDecompress, js8Text, packCallsign, packGrid, setJscWords, TX, unpackCallsign, unpackGrid } from '../src/digi/js8/varicode';
import { FFT } from '../src/digi/js8/fft';
import { js8AutoReply } from '../src/ui/js8ui';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
setJscWords(JSON.parse(readFileSync(new URL('../src/data/jsc-words.json', import.meta.url), 'utf8')));

// Deterministic noise.
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed + 1) / 0x80000001; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());

await t('FFT matches a direct DFT for mixed-radix sizes', () => {
  for (const n of [12, 47, 60, 94, 240]) {
    const re = Float64Array.from({ length: n }, () => rnd() - 0.5), im = Float64Array.from({ length: n }, () => rnd() - 0.5);
    const R = new Float64Array(n), I = new Float64Array(n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) { const a = (-2 * Math.PI * j * k) / n; R[k] += re[j] * Math.cos(a) - im[j] * Math.sin(a); I[k] += re[j] * Math.sin(a) + im[j] * Math.cos(a); }
    new FFT(n).forward(re, im);
    for (let k = 0; k < n; k++) { assert.ok(Math.abs(re[k] - R[k]) < 1e-9 && Math.abs(im[k] - I[k]) < 1e-9, `${n}`); }
  }
});

await t('CRC-12 and tones: Costas arrays in place, 8 tones, CRC checks', () => {
  const tones = js8Encode(3, 'HELLOWORLD12', COSTAS.original);
  assert.equal(tones.length, 79);
  assert.deepEqual(tones.slice(0, 7), [4, 2, 5, 6, 1, 3, 0]);
  assert.deepEqual(tones.slice(36, 43), [4, 2, 5, 6, 1, 3, 0]);
  assert.ok(tones.every((x) => x >= 0 && x < 8));
  assert.notDeepEqual(js8Encode(3, 'HELLOWORLD12', COSTAS.modified).slice(0, 7), tones.slice(0, 7));
  assert.equal(crc12(new Uint8Array(11)), 42); // zero message: remainder 0, xor 42
  assert.throws(() => js8Encode(0, 'short', COSTAS.original));
});

function cycle(sub: typeof JS8_SUBMODES.Normal, sigs: { frame: string; type: number; hz: number; snr: number; dt?: number }[]) {
  const buf = new Float32Array(sub.txSeconds * 12000);
  const sigma = 0.05;
  for (let i = 0; i < buf.length; i++) buf[i] = sigma * gauss();
  const n2500 = (sigma * sigma * 2500) / 6000;
  for (const s of sigs) {
    const a = js8Audio(js8Encode(s.type, s.frame, COSTAS[sub.costas]), sub, s.hz, 12000, Math.sqrt(2 * n2500 * 10 ** (s.snr / 10)));
    const off = Math.round((sub.startDelayMs / 1000 + (s.dt ?? 0)) * 12000);
    for (let i = 0; i < a.length && off + i < buf.length; i++) buf[off + i] += a[i];
  }
  return buf;
}

await t('Normal: three signals in noise decode, with frequency and timing', () => {
  const sub = JS8_SUBMODES.Normal;
  const d = new Js8Decoder(sub).decode(cycle(sub, [
    { frame: 'HELLOWORLD12', type: 1, hz: 1200, snr: -8 },
    { frame: 'abcdEFGH-+90', type: 2, hz: 1650, snr: -12, dt: 0.3 },
    { frame: 'K7STYXXXXXXX', type: 3, hz: 2100, snr: -14, dt: -0.2 },
  ]));
  const by = new Map(d.map((x) => [x.frame, x]));
  assert.equal(d.length, 3, d.map((x) => x.frame).join(','));
  assert.ok(Math.abs(by.get('HELLOWORLD12')!.freq - 1200) < 1.5);
  assert.equal(by.get('abcdEFGH-+90')!.type, 2);
  assert.ok(Math.abs(by.get('abcdEFGH-+90')!.dt - 0.3) < 0.1);
  assert.ok(Math.abs(by.get('K7STYXXXXXXX')!.dt + 0.2) < 0.1);
});

await t('Fast and Turbo (modified Costas) decode', () => {
  for (const name of ['Fast', 'Turbo'] as const) {
    const sub = JS8_SUBMODES[name];
    const d = new Js8Decoder(sub).decode(cycle(sub, [{ frame: 'TESTFRAME123', type: 4, hz: 1500, snr: -4 }]));
    assert.equal(d[0]?.frame, 'TESTFRAME123', name);
  }
});

await t('Two overlapping signals: the second decodes after the first is subtracted', () => {
  const sub = JS8_SUBMODES.Normal;
  const d = new Js8Decoder(sub).decode(cycle(sub, [{ frame: 'AAAAAAAAAAAA', type: 0, hz: 1500, snr: -4 }, { frame: 'BBBBBBBBBBBB', type: 0, hz: 1525, snr: -10 }]));
  assert.deepEqual(d.map((x) => x.frame).sort(), ['AAAAAAAAAAAA', 'BBBBBBBBBBBB']);
});

await t('Noise alone decodes nothing', () => {
  const sub = JS8_SUBMODES.Normal;
  assert.deepEqual(new Js8Decoder(sub).decode(cycle(sub, [])), []);
});

const frames = (text: string, o: { sel?: string; sub?: number; me?: string } = {}) => buildMessageFrames({ mycall: o.me ?? 'K7STY', mygrid: 'DM43', selectedCall: o.sel, text, submode: o.sub ?? 0 });
const said = (f: { frame: string; type: number }[]) => f.map((x) => js8Text(x.frame, x.type).text).join('');

await t('Callsigns, grids and SNR round-trip', () => {
  for (const c of ['K7STY', 'KN4CRD', 'W1AW', 'G4ABC', '3DA0XYZ', '@ALLCALL']) { const p = packCallsign(c); assert.equal(unpackCallsign(p.packed, p.portable), c); }
  for (const g of ['DM43', 'FN31', 'JO01', 'RR99', 'AA00']) assert.equal(unpackGrid(packGrid(g)), g);
});

await t('CQ, heartbeat and directed commands', () => {
  const cq = frames('CQ CQ CQ DM43');
  assert.equal(cq.length, 1); assert.equal(cq[0].type, TX.First | TX.Last);
  const tcq = js8Text(cq[0].frame, cq[0].type);
  assert.equal(tcq.text, 'K7STY: @ALLCALL CQ CQ CQ DM43 '); assert.ok(tcq.isCq); assert.equal(tcq.grid, 'DM43');
  assert.equal(said(frames('@HB HEARTBEAT DM43')), 'K7STY: @HB HEARTBEAT DM43 ');
  assert.equal(said(frames('KN4CRD SNR?')), 'K7STY: KN4CRD SNR? ');
  assert.equal(said(frames('KN4CRD SNR -12')), 'K7STY: KN4CRD SNR -12 ');
  assert.equal(said(frames('KN4CRD 73')), 'K7STY: KN4CRD 73 ');
  const d = js8Text(frames('KN4CRD GRID?')[0].frame, 3);
  assert.equal(d.from, 'K7STY'); assert.equal(d.to, 'KN4CRD'); assert.equal(d.cmd, ' GRID?');
  assert.equal(said(frames('KN4CRD ACK', { me: 'K7STY/P' })), 'K7STY/P: KN4CRD ACK ');
});

await t('Free text: Normal (Huffman or JSC) and Fast (JSC data frames), to a selected call', () => {
  const n = frames('HELLO WORLD THIS IS A TEST OF FREE TEXT', { sel: 'KN4CRD' });
  assert.ok(n.length >= 3);
  assert.equal(n[0].type & TX.First, TX.First); assert.equal(n[n.length - 1].type & TX.Last, TX.Last);
  assert.equal(said(n), 'K7STY: KN4CRD  HELLO WORLD THIS IS A TEST OF FREE TEXT');
  const f = frames('KN4CRD GOOD MORNING FROM ARIZONA', { sub: 1 });
  assert.ok(f.slice(1).every((x) => x.type & TX.Data));
  assert.equal(said(f), 'K7STY: KN4CRD  GOOD MORNING FROM ARIZONA');
});

await t('JSC compression round-trips words and numbers', () => {
  for (const s of ['HELLO WORLD', 'THE QUICK BROWN FOX 73', 'POTA US-1234 QRT']) {
    const bits = jscCompress(s).flatMap((p) => p.bits);
    assert.equal(jscDecompress(bits), s);
  }
});

await t('Stored messages get JS8Call\'s CRC-16 checksum', () => {
  assert.equal(checksum16('HELLO'), '387');
  assert.ok(said(frames('KN4CRD MSG HELLO')).endsWith('HELLO 387'));
});

await t('Whole chain: typed text → frames → audio → decoder → text', () => {
  const sub = JS8_SUBMODES.Normal;
  const f = frames('KN4CRD HOW ARE YOU');
  const dec = new Js8Decoder(sub);
  let text = '';
  for (const x of f) {
    const got = dec.decode(cycle(sub, [{ frame: x.frame, type: x.type, hz: 1000, snr: -10 }]));
    assert.equal(got.length, 1);
    text += js8Text(got[0].frame, got[0].type).text;
  }
  assert.equal(text, 'K7STY: KN4CRD  HOW ARE YOU');
});

await t('Automatic replies say what JS8Call says, and pack as directed frames', () => {
  assert.equal(js8AutoReply(' SNR?', 'G4ABC', { snr: -7, grid: 'DM43cf', info: '' }), 'G4ABC SNR -07');
  assert.equal(js8AutoReply(' GRID?', 'G4ABC', { snr: 0, grid: 'DM43cf', info: '' }), 'G4ABC GRID DM43');
  assert.equal(js8AutoReply(' INFO?', 'G4ABC', { snr: 0, grid: '', info: '' }), null);
  assert.equal(js8AutoReply(' INFO?', 'G4ABC', { snr: 0, grid: '', info: 'FT-710 50W' }), 'G4ABC INFO FT-710 50W');
  assert.equal(js8AutoReply(' HEARING?', 'G4ABC', { snr: 0, grid: '', info: '' }), null);
  assert.equal(said(frames('G4ABC SNR -07')), 'K7STY: G4ABC SNR -07 ');
  assert.equal(said(frames('G4ABC GRID DM43')), 'K7STY: G4ABC GRID DM43');
  const d = js8Text(frames('K7STY SNR -05', { me: 'G4ABC' })[0].frame, 3);
  assert.equal(d.cmd, ' SNR'); assert.equal(d.num, '-05');
});

await t('Two speeds: a Fast decoder and a Normal decoder each find only their own signal', () => {
  const n = JS8_SUBMODES.Normal, f = JS8_SUBMODES.Fast;
  const buf = cycle(n, [{ frame: 'NORMALFRAME1', type: 0, hz: 900, snr: -6 }]);
  const fast = cycle(f, [{ frame: 'FASTFRAME123', type: 4, hz: 1800, snr: -2 }]);
  for (let i = 0; i < fast.length; i++) buf[i] += fast[i];
  assert.deepEqual(new Js8Decoder(n).decode(buf).map((x) => x.frame), ['NORMALFRAME1']);
  assert.deepEqual(new Js8Decoder(f).decode(buf.subarray(0, f.txSeconds * 12000)).map((x) => x.frame), ['FASTFRAME123']);
});

// Reference values from JS8Call's own code (varicode.cpp buildMessageFrames and JS8.cpp encode, built from
// github.com/js8call/js8call, Dec 2026): the same text must give the same frames, and each frame the same 79 tones.
await t('frames and tones match JS8Call exactly', () => {
  const fr = (text: string) => buildMessageFrames({ mycall: 'K7STY', mygrid: 'DM43CF', selectedCall: '', text, submode: 0 }).map((f) => `${f.frame} ${f.type}`);
  assert.deepEqual(fr('HEARTBEAT DM43'), ['2VoBjkPgOpDu 3']);
  assert.deepEqual(fr('@HB HEARTBEAT DM43'), ['2VoBjkPgOpDu 3']);
  assert.deepEqual(fr('CQ CQ CQ DM43'), ['2VoBjkPgPpDu 3']);
  assert.deepEqual(fr('HELLO WORLD'), ['tYuMzoX+++++ 3']);
  assert.equal(js8Encode(3, '2VoBjkPgOpDu', COSTAS.original).join(''), '4256130707443663576304635307311700134256130023762135556315230631570310744256130');
  assert.equal(js8Encode(3, 'tYuMzoX+++++', COSTAS.original).join(''), '4256130636300710160051117152307551524256130674270267562417777777777377404256130');
});

await t('Heartbeat acknowledgement: JS8Call\'s wording, sent as one directed frame with the SNR', async () => {
  (globalThis as Record<string, unknown>).document ??= undefined;
  const { js8HeartbeatAck, HB_ACK_GAP_MS } = await import('../src/ui/js8ui');
  const text = js8HeartbeatAck('K9AHO', -17);
  assert.equal(text, 'K9AHO HEARTBEAT SNR -17');
  const f = frames(text);
  assert.equal(f.length, 1, 'one frame');
  assert.equal(said(f), 'K7STY: K9AHO HEARTBEAT SNR -17 ');
  assert.equal(said(frames(js8HeartbeatAck('KE5UBJ', 2))), 'K7STY: KE5UBJ HEARTBEAT SNR +02 ');
  assert.ok(HB_ACK_GAP_MS >= 10 * 60_000, 'once per station in 10 minutes');
  const ui = (await import('node:fs')).readFileSync('src/ui/js8ui.ts', 'utf8');
  assert.match(ui, /if \(!cfg\(\)\.hbAck \|\| !active\) return;/, 'off unless turned on');
  assert.match(ui, /t\.isHeartbeat && !t\.isCq && from && from !== me/, 'heartbeats only (not CQs), and never your own');
});

console.log(fails ? `${fails} FAILED` : 'All JS8 tests passed');
process.exit(fails ? 1 : 0);
