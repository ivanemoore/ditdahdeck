// Quansheng UV-K5 with the CEC firmware: DitDahDeck's messages, read the way the firmware reads them (a copy of its
// CEC_ReceiveRemoteCommand and ProcessRemoteControl, phdlee/uvk5cec, Apache-2.0), the radio's answers, and the driver.
import assert from 'node:assert/strict';
import { CecReader, UvK5Cec, cecFreq, cecFt8, cecModeFt8, cecPacket } from '../src/radio/uvk5cec';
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
      return { cmd: h[4], len: h[5] + (h[6] << 8), d: h.slice(7, 12), payload };
    }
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
  await r.setFrequency(432_065_000);
  assert.equal(r.state.freqHz, 432_065_000); assert.equal(remembered, 432_065_000);
  await assert.rejects(() => r.setPtt(true), /keys itself/);
  await r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200);
  assert.equal(sent.at(-1)![4], 0x35); assert.ok(r.state.tx && r.sending, 'sending: TX shown');
  await assert.rejects(() => r.sendFt8Tones(ft8Tones('CQ K7STY DM43')!, 1200), /still sending/, 'not twice at once');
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
  await r.disconnect();
}
console.log('PASS  UV-K5 (CEC): messages read as the firmware reads them, its answers, the driver');
process.exit(0);
