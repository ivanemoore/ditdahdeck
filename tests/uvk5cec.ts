// Quansheng UV-K5 with the CEC firmware: DitDahDeck's messages, read the way the firmware reads them (a copy of its
// CEC_ReceiveRemoteCommand and ProcessRemoteControl, phdlee/uvk5cec, Apache-2.0), the radio's answers, and the driver.
import assert from 'node:assert/strict';
import { CecReader, UVK5_GUIDE, UvK5Cec, cecFreq, cecFt8, cecModeFt8, cecPacket, cecWspr, cecWsprSave } from '../src/radio/uvk5cec';
import { mss, wsprPressIn, wsprSymbols } from '../src/digi/wspr';
import { ft8Tones } from '../src/digi/wsjt/ft8tones';
import type { Transport } from '../src/radio/types';

const STX = [0x59, 0x57, 0x58, 0x73], ETX = [0x95, 0x75, 0x85, 0x37];
/** The firmware's reading: byte by byte until ETX, STX 16 bytes back, then `length` payload bytes for commands below 0x50. */
function firmwareRead(bytes: Uint8Array) {
  const buf: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    buf.push(bytes[i++]);
    const n = buf.length;
    if (n < 5) continue;
    if (ETX.every((v, k) => buf[n - 4 + k] === v)) {
      if (n < 15) return null;
      if (!STX.every((v, k) => buf[n - 16 + k] === v)) return null;
      const h = buf.slice(n - 16);
      const payload: number[] = [];
      if (h[4] < 0x50) for (let k = 0; k < h[5]; k++) payload.push(bytes[i++]);
      return { cmd: h[4], len: h[5] + (h[6] << 8), d: h.slice(7, 12), payload, start: n - 16 };
    }
    if (n > 15) return null; // no end marker in the first 16 bytes: the firmware drops it (ceccommon.c)
  }
  return null;
}
// Frequency: the firmware's BasicFreq (10 Hz steps) = data1 + data2<<8 + data3<<16 + data4<<24.
{
  const f = firmwareRead(cecFreq(144_174_000))!;
  assert.equal(f.cmd, 0x32);
  assert.equal(f.d[0] + (f.d[1] << 8) + (f.d[2] << 16) + (f.d[3] << 24), 14_417_400, '144.174 MHz as 14417400 (10 Hz steps)');
  const g = firmwareRead(cecFreq(432_065_000))!;
  assert.equal(g.d[0] + (g.d[1] << 8) + (g.d[2] << 16) + (g.d[3] << 24), 43_206_500, '432.065 MHz');
}
// FT8: subFreq = (data1 << 8) + data2, added to BasicFreq (10 Hz steps); mode = data5 (0 = FT8); the 79 tones follow.
{
  const tones = ft8Tones('CQ K7STY DM43')!;
  const f = firmwareRead(cecFt8(tones, 1500))!;
  assert.equal(f.cmd, 0x35); assert.equal(f.len, 79);
  assert.equal((f.d[0] << 8) + f.d[1], 150, '1500 Hz offset as 150 (10 Hz steps)');
  assert.equal(f.d[4], 0, 'mode 0: FT8');
  assert.deepEqual(f.payload, tones, 'the 79 tones as the payload');
  assert.equal((firmwareRead(cecFt8(tones, 2950))!.d[0] << 8) + firmwareRead(cecFt8(tones, 2950))!.d[1], 295);
  assert.throws(() => cecFt8([1, 2, 3], 1500), /79 tones/);
  assert.throws(() => cecFt8(new Array(79).fill(8), 1500), /79 tones/);
}
// Mode and the mode question.
assert.equal(firmwareRead(cecModeFt8())!.cmd, 0x31); assert.equal(firmwareRead(cecModeFt8())!.d[4], 0);
// The radio's answers, in pieces and after noise: "which mode" (0x21, data1 0x02, data2 2 = FT8 screen) and a key press.
{
  const r = new CecReader();
  const ans = cecPacket(0x21, [0x02, 0x02]), key = cecPacket(0x21, [205, 0x02]);
  const all = new Uint8Array([0x00, 0x13, ...ans, ...key]);
  const got = [...r.push(all.slice(0, 9)), ...r.push(all.slice(9, 25)), ...r.push(all.slice(25))];
  assert.deepEqual(got, [{ cmd: 0x21, d1: 0x02, d2: 0x02 }, { cmd: 0x21, d1: 205, d2: 0x02 }]);
}
// The driver: connect asks the mode (answered: FT8 screen), sets FT8 and the frequency; each FT8 transmission is one
// message; PTT can't be keyed from here.
{
  const sent: Uint8Array[] = [];
  const t: Transport = { label: 'fake', onData: null, onClose: null, open: async () => undefined, close: async () => undefined,
    write: async (b) => { sent.push(b); if (b[4] === 0x21 && b[7] === 0x01) setTimeout(() => t.onData?.(cecPacket(0x21, [0x02, 0x02])), 10); } };
  let remembered = 0;
  const r = new UvK5Cec(t, { freqHz: 144_174_000, remember: (hz) => { remembered = hz; } });
  const logs: string[] = [];
  r.onLog = (d, m) => logs.push(`${d}:${m}`);
  await r.connect();
  assert.ok(logs.some((l) => /in its FT8 screen/.test(l)), `connect: the radio said FT8 screen (${logs.join(' | ')})`);
  assert.deepEqual(sent.map((b) => b[4]), [0x21, 0x31, 0x32], 'asked the mode, set FT8, set the frequency');
  await r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200);
  assert.equal(sent.at(-1)![4], 0x35, 'FT8 on 2 m, the band the screen was opened on');
  await new Promise((res) => setTimeout(res, 13_000));
  await r.setFrequency(432_065_000);
  assert.equal(r.state.freqHz, 432_065_000); assert.equal(remembered, 432_065_000);
  // It transmits through the filter and amplifier of its VFO's band (K7STY on 70 cm, Jan 2027, screen opened on 2 m):
  // another band needs the VFO changed and the screen opened again; nothing goes out until then.
  assert.match(r.state.guide ?? '', /Band changed to 70 cm.*VFO to 70 cm/, 'the guide says what to do on the radio');
  const n0 = sent.length;
  await assert.rejects(() => r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200), /opened on 2 m.*70 cm.*Nothing was sent/);
  assert.equal(sent.length, n0, 'nothing sent');
  t.onData?.(cecPacket(0x21, [0xb1, 1])); // reopened with the VFO on 70 cm
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(r.state.guide, undefined, 'screen reopened: the guide clears');
  await r.setFrequency(432_065_000);
  assert.equal(r.state.guide, undefined, 'same band: no band warning');
  await assert.rejects(() => r.setPtt(true), /keys itself/);
  await r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200);
  assert.equal(sent.at(-1)![4], 0x35); assert.ok(r.state.tx && r.sending, 'sending: TX shown');
  await assert.rejects(() => r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200), /still sending/, 'not twice at once');
  // The FT8 screen opened on the radio (K7STY, Jan 2027: it came back on its own VFO frequency): FT8 mode and
  // DitDahDeck's frequency go to it again.
  await new Promise((res) => setTimeout(res, 13_000)); // the last transmission ends
  const before = sent.length;
  t.onData?.(cecPacket(0x21, [0xb1, 1]));
  await new Promise((res) => setTimeout(res, 50));
  const again = sent.slice(before).map((b) => b[4]);
  assert.deepEqual(again, [0x31, 0x32], `FT8 screen opened: mode and frequency sent again (${again.join(',')})`);
  assert.equal(firmwareRead(sent.at(-1)!)!.d[0] + (firmwareRead(sent.at(-1)!)!.d[1] << 8) + (firmwareRead(sent.at(-1)!)!.d[2] << 16) + (firmwareRead(sent.at(-1)!)!.d[3] << 24), 43_206_500, 'the frequency it was on (432.065)');
  await r.disconnect();
}
// No answer: connected, with what to do on the radio.
{
  const t: Transport = { label: 'fake', onData: null, onClose: null, open: async () => undefined, close: async () => undefined, write: async () => undefined };
  const r = new UvK5Cec(t);
  const logs: string[] = [];
  r.onLog = (d, m) => logs.push(`${d}:${m}`);
  await r.connect();
  assert.ok(r.state.connected && logs.some((l) => /DIG\.M/.test(l) && /long-press MENU/.test(l)), 'no answer: says how to open the FT8 screen');
  assert.equal(r.state.freqHz, 144_174_000, 'starts on 2 m FT8');
  // Not in its FT8 screen: nothing is sent, and it says why (K7STY: tones went to a radio that wasn't listening).
  await assert.rejects(() => r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1500), /DIG\.M.*Nothing was sent/);
  await r.disconnect();
}
// WSPR: stored in slot 1 with 0x38 (data 1 = slot); the radio writes payload bytes 10–57 to its memory, and in
// T.WSPR sends them: 58 57 check, byte 2 = audio offset (10 Hz steps), bytes 3–43 the symbols (2 bits, lowest first).
{
  const syms = wsprSymbols('K7STY', 'DM43', 37);
  const f = firmwareRead(cecWsprSave(0, 'k7sty', syms, 1500))!;
  assert.ok(f, 'the firmware reads the message (header within its first 16 bytes)');
  assert.equal(f.cmd, 0x38); assert.equal(f.d[0], 0, 'slot 1'); assert.equal(f.len, 58);
  assert.equal(String.fromCharCode(...f.payload.slice(0, 5)), 'K7STY'); assert.equal(f.payload[5], 0, 'the name ends with a 0');
  const stored = f.payload.slice(10, 58);
  assert.deepEqual([stored[0], stored[1]], [0x58, 0x57], 'the stored slot\'s check bytes');
  assert.equal(stored[2], 150, '1500 Hz');
  const out: number[] = [];
  let byte = 3, bit = 0;
  for (let i = 0; i < 162; i++) { out.push((stored[byte] >> bit) & 3); bit += 2; if (bit > 6) { bit = 0; byte++; } }
  assert.deepEqual(out, syms, 'T.WSPR sends the same 162 symbols');
  assert.throws(() => cecWsprSave(0, 'K7STY', [0, 1], 1500), /162 symbols/);
  assert.throws(() => cecWsprSave(3, 'K7STY', syms, 1500), /slots 1 to 3/);
  // Filler ahead of a message (tried in c8e87a5) makes the firmware drop it.
  const lead = new Uint8Array(40 + 16); lead.set(cecFreq(144_489_000), 40);
  assert.equal(firmwareRead(lead), null, 'a message not at the start is dropped');
  // Straight from the FT8 screen (0x35, mode 2), as in 2c682c6: header at the start, 41 bytes, same packing.
  const g = firmwareRead(cecWspr(syms, 1500))!;
  assert.ok(g && g.start === 0, 'read as the firmware reads it');
  assert.equal(g.cmd, 0x35); assert.equal(g.d[4], 2); assert.equal((g.d[0] << 8) + g.d[1], 150); assert.equal(g.len, 41);
  assert.deepEqual(g.payload, f.payload.slice(13, 54), 'the same 41 symbol bytes as the stored slot');
  assert.equal(wsprPressIn(Date.UTC(2027, 0, 2, 9, 21, 30)), 31_000, '09:21:30 → press at 09:22:01');
  assert.equal(wsprPressIn(Date.UTC(2027, 0, 2, 9, 22, 1)), 0, 'at 09:22:01: now');
  assert.equal(wsprPressIn(Date.UTC(2027, 0, 2, 9, 22, 2)), 119_000, 'just missed: the next even minute');
  assert.deepEqual([mss(119_000), mss(60_500), mss(59_500), mss(59_000), mss(400), mss(0)], ['1:59', '1:01', '1:00', '0:59', '0:01', '0:00'], 'the countdown as m:ss (59.5 s is 1:00, not 0:00)');
}
// 10 m and 6 m: off unless the filter setting is on (harmonics without an external filter); the guide for the radio.
{
  const mk = (answer: number | null, hfBands = false) => {
    const sent: Uint8Array[] = [];
    const t: Transport = { label: 'fake', onData: null, onClose: null, open: async () => undefined, close: async () => undefined,
      write: async (b) => { sent.push(b); if (answer !== null && b[4] === 0x21 && b[7] === 0x01) setTimeout(() => t.onData?.(cecPacket(0x21, [0x02, answer])), 5); } };
    return { r: new UvK5Cec(t, { freqHz: 28_074_000, hfBands }), t, sent };
  };
  const a = mk(2);
  assert.deepEqual(a.r.caps.bands, ['2', '70c'], 'no filter setting: 2 m and 70 cm only');
  await a.r.connect();
  assert.equal(a.r.state.freqHz, 144_174_000, 'a 10 m frequency from before: back to 2 m without the filter setting');
  assert.equal(a.r.state.guide, undefined, 'in the FT8 screen: no guide');
  await a.r.setFrequency(28_074_000);
  await assert.rejects(() => a.r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1500), /external low-pass or band-pass filter/, 'FT8 on 10 m refused');
  await assert.rejects(() => a.r.saveWspr(wsprSymbols('K7STY', 'DM43', 37), 1500, 'K7STY'), /external/, 'WSPR on 10 m refused');
  await a.r.setFrequency(432_065_000);
  await assert.rejects(() => a.r.saveWspr(wsprSymbols('K7STY', 'DM43', 37), 1500, 'K7STY'), /no 70 cm WSPR/);
  await a.r.setFrequency(144_489_000);
  await a.r.saveWspr(wsprSymbols('K7STY', 'DM43', 37), 1500, 'K7STY');
  assert.equal(firmwareRead(a.sent.at(-1)!)!.cmd, 0x38, 'WSPR on 2 m stored in the radio');
  await a.r.sendWspr(wsprSymbols('K7STY', 'DM43', 37), 1500);
  assert.equal(firmwareRead(a.sent.at(-1)!)!.cmd, 0x35, 'or sent straight from the FT8 screen'); assert.ok(a.r.state.tx);
  await a.r.disconnect();
  const b = mk(2, true);
  assert.deepEqual(b.r.caps.bands, ['10', '6', '2', '70c'], 'filter setting on: 10 m and 6 m too');
  await b.r.connect();
  assert.equal(b.r.state.freqHz, 28_074_000);
  await b.r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1500);
  assert.equal(b.sent.at(-1)![4], 0x35, 'FT8 on 10 m with the filter setting: sent');
  await b.r.disconnect();
  // The guide: no answer → the setup steps; digital mode but not FT8 → long-press MENU; opened → gone; closed → reopen.
  const c = mk(null); await c.r.connect();
  assert.equal(c.r.state.guide, UVK5_GUIDE.setup); assert.match(UVK5_GUIDE.setup, /DIG\.M → ON.*off and on.*long-press MENU/);
  c.t.onData?.(cecPacket(0x21, [0xb1, 1])); await new Promise((res) => setTimeout(res, 20));
  assert.equal(c.r.state.guide, undefined, 'FT8 screen opened: the guide goes');
  c.t.onData?.(cecPacket(0x21, [0xb1, 0])); await new Promise((res) => setTimeout(res, 20));
  assert.equal(c.r.state.guide, UVK5_GUIDE.reopen, 'closed again: says to reopen it');
  await c.r.disconnect();
  const d = mk(1); await d.r.connect();
  assert.equal(d.r.state.guide, UVK5_GUIDE.open, 'DIG.M on, not the FT8 screen: long-press MENU');
  await d.r.disconnect();
}
console.log('PASS  UV-K5 (CEC): messages read as the firmware reads them, its answers, the driver, WSPR, the 10 m / 6 m filter setting, the guide');
process.exit(0);
