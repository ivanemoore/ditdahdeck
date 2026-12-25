// Radio auto-detection against simulated radios, each answering only at its own baud rate.
import assert from 'node:assert/strict';
import { ASCII_PROBES, CIV_ADDRESSES, civRead, detectOnPort, detectRadio, FT817_UNSAFE, pickByName, type PortToProbe } from '../src/radio/detect';
import type { Transport } from '../src/radio/types';
import { SimFt710Transport } from '../src/transport/sim-ft710';
import { SimQmxTransport } from '../src/transport/sim-qmx';
import { SimTrUsdxTransport } from '../src/transport/sim-trusdx';
import { SimG90Transport } from '../src/transport/sim-g90';
import { SimFt817Transport } from '../src/transport/sim-ft817';
import { SimKenwoodTransport } from '../src/transport/sim-kenwood';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };

/** At the wrong speed a real port hears garbage and answers garbage (or nothing). */
class WrongBaud implements Transport {
  label = 'wrong baud'; onData: ((c: Uint8Array) => void) | null = null; onClose: (() => void) | null = null;
  async open() { /* */ }
  async close() { /* */ }
  async write(d: Uint8Array) { if (d.length > 2) setTimeout(() => this.onData?.(new Uint8Array([0x80, 0xf8, 0x00, 0x78].slice(0, d.length % 4 + 1))), 2); }
}
/** A port with a radio on it; records every byte sent to it (to check what an FT-817 would have received). */
function port(make: () => Transport, baud: number, name?: string) {
  const sent: number[] = []; const bauds: number[] = [];
  const p: PortToProbe = {
    label: name ?? 'sim', name,
    async open(b) {
      bauds.push(b);
      const real = b === baud ? make() : new WrongBaud();
      await real.open();
      const w = real.write.bind(real);
      real.write = async (d: Uint8Array) => { if (b === baud) sent.push(...d); return w(d); };
      return real;
    },
  };
  return { p, sent, bauds };
}

await t('no probe byte is an FT-817 command that could key it, switch it off, lock it or write memory', () => {
  const bytes = [0xfd, ...ASCII_PROBES.id, ...ASCII_PROBES.om, ...ASCII_PROBES.k4, ...ASCII_PROBES.pc, ...CIV_ADDRESSES.flatMap((a) => [...civRead(a.addr)]), 0x03];
  const bad = bytes.filter((b) => FT817_UNSAFE.has(b));
  assert.deepEqual(bad, []);
});

await t('FT-710 at 38400', async () => {
  const r = await detectOnPort(port(() => new SimFt710Transport(), 38400).p);
  assert.equal(r?.rig, 'ft710'); assert.equal(r?.baud, 38400);
});
await t('FT-991A at 4800 (named by its ID), after trying the faster speeds', async () => {
  const { p, bauds } = port(() => Object.assign(new SimFt710Transport(), { id: '0670' }), 4800);
  const r = await detectOnPort(p);
  assert.equal(r?.rig, 'ft991'); assert.equal(r?.baud, 4800);
  assert.ok(bauds.length >= 4);
});
await t('FTX-1 (1 stop bit)', async () => {
  const r = await detectOnPort(port(() => Object.assign(new SimFt710Transport(), { id: '0840', ftx1: true }), 38400).p);
  assert.equal(r?.rig, 'ftx1'); assert.equal(r?.stopBits, 1);
});
await t('QMX and (tr)uSDX told apart', async () => {
  assert.equal((await detectOnPort(port(() => new SimQmxTransport(), 115200).p))?.rig, 'qmx');
  assert.equal((await detectOnPort(port(() => new SimTrUsdxTransport(), 115200).p))?.rig, 'trusdx');
});
await t('Kenwoods by their ID, the TS-480 by its power answer', async () => {
  for (const [id, rig] of [['021', 'ts590'], ['023', 'ts590'], ['024', 'ts890'], ['022', 'ts990']] as const) {
    assert.equal((await detectOnPort(port(() => new SimKenwoodTransport(rig, id), 115200).p))?.rig, rig, id);
  }
  const ts480 = await detectOnPort(port(() => new SimKenwoodTransport('ts480'), 57600).p);
  assert.equal(ts480?.rig, 'ts480'); assert.equal(ts480?.baud, 57600);
});
await t('Elecrafts told apart by OM and K4', async () => {
  for (const rig of ['kx2', 'kx3', 'k3', 'k4'] as const) {
    const r = await detectOnPort(port(() => new SimKenwoodTransport(rig), 38400).p);
    assert.equal(r?.rig, rig);
  }
});
await t('Icom IC-7300 by its CI-V address', async () => {
  const r = await detectOnPort(port(() => Object.assign(new SimG90Transport(), { address: 0x94 }), 19200).p);
  assert.equal(r?.rig, 'ic7300'); assert.equal(r?.civAddr, 0x94); assert.equal(r?.alternatives, undefined);
});
await t('0xA4: X6100 by its USB name, otherwise a choice between the radios that use it', async () => {
  const named = await detectOnPort(port(() => Object.assign(new SimG90Transport(), { address: 0xa4 }), 115200, 'Xiegu X6100').p);
  assert.equal(named?.rig, 'x6100'); assert.equal(named?.alternatives, undefined);
  const anon = await detectOnPort(port(() => Object.assign(new SimG90Transport(), { address: 0xa4 }), 115200, 'CP2102 USB to UART').p);
  assert.deepEqual(anon?.alternatives, ['ic705', 'x6100', 'x6200']);
});
await t('G90 at 0x70, 19200', async () => {
  const r = await detectOnPort(port(() => new SimG90Transport(), 19200, 'USB-SERIAL CH340').p);
  assert.equal(r?.rig, 'g90'); assert.equal(r?.civAddr, 0x70); assert.ok(r?.alternatives?.includes('x5105'));
});
await t('FT-817 at 9600: found by its frequency read; it only ever received safe bytes', async () => {
  const { p, sent } = port(() => new SimFt817Transport(), 9600);
  const r = await detectOnPort(p, { ft817: true });
  assert.equal(r?.rig, 'ft817'); assert.equal(r?.baud, 9600); assert.ok(r?.alternatives?.includes('ft857'));
  assert.deepEqual(sent.filter((b) => FT817_UNSAFE.has(b)), []);
});
await t('FT-817 left half-way through a command still answers (the 0x03 bytes re-sync it)', async () => {
  const { p } = port(() => { const s = new SimFt817Transport(); (s as unknown as { open_: boolean }).open_ = true; void s.write(new Uint8Array([0x88, 0x88])); return s; }, 38400);
  const r = await detectOnPort(p, { bauds: [], ft817: true });
  assert.equal(r?.rig, 'ft817');
});
await t('nothing there: no radio, and the FT-817 pass can be left out', async () => {
  const dead = port(() => new WrongBaud(), -1);
  assert.equal(await detectOnPort(dead.p, { ft817: true }), null);
  const fast = port(() => new WrongBaud(), -1);
  await detectOnPort(fast.p);
  assert.equal(fast.bauds.length, 6, 'FT-817 speeds not tried unless asked');
  const ft = port(() => new SimFt817Transport(), 9600);
  assert.equal(await detectOnPort(ft.p), null, 'an FT-817 is not looked for by default');
});
await t('several ports: skips the one that does not answer', async () => {
  const r = await detectRadio([port(() => new WrongBaud(), -1, 'Standard COM').p, port(() => new SimFt710Transport(), 38400, 'Enhanced COM').p], { ft817: false });
  assert.equal(r?.port.label, 'Enhanced COM'); assert.equal(r?.found.rig, 'ft710');
});
await t('USB names', () => {
  assert.equal(pickByName('ICOM IC-705', ['ic705', 'x6100', 'x6200']), 'ic705');
  assert.equal(pickByName('X6200 Serial', ['ic705', 'x6100', 'x6200']), 'x6200');
  assert.equal(pickByName(undefined, ['g90']), null);
});
console.log(fails ? `${fails} FAILED` : 'All detection tests passed');
process.exit(fails ? 1 : 0);
