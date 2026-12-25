// Android USB reconnects: only the newest connection hears the port (the 7-copies-of-every-reply bug).
import assert from 'node:assert/strict';

type L = { ev: string; fn: (e: any) => void };
const ls: L[] = [];
let opens = 0, closes = 0, failNext = false;
const plugin = {
  addListener: async (ev: string, fn: (e: any) => void) => { const l = { ev, fn }; ls.push(l); return { remove: () => { const i = ls.indexOf(l); if (i >= 0) ls.splice(i, 1); } }; },
  open: async () => { opens++; if (failNext) { failNext = false; throw new Error('Open failed'); } },
  close: async () => { closes++; },
  setSignals: async () => undefined,
  write: async () => undefined,
};
const emit = (ev: string, e: any) => ls.filter((l) => l.ev === ev).forEach((l) => l.fn(e));
(globalThis as any).window = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { RigSerial: plugin } } };

const { AndroidUsbTransport } = await import('../src/platform');
const dev = { deviceId: 1, port: 0, vendorId: 0x10c4, productId: 0xea70, name: 'CP2105', driver: 'cp21xx' } as any;
const mk = () => { const t = new AndroidUsbTransport(dev, { baudRate: 38400, stopBits: 2 }); const got: string[] = []; let closed = 0; t.onData = (d) => got.push(new TextDecoder().decode(d)); t.onClose = () => closed++; return { t, got, closed: () => closed }; };
const data = (s: string) => emit('data', { data: Buffer.from(s).toString('base64') });

let fails = 0;
const t = async (n: string, f: () => Promise<void>) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };

await t('dropped, a failed attempt, then reconnected: each reply arrives once, at the new connection only', async () => {
  const a = mk(); await a.t.open();
  data('IF1;'); assert.deepEqual(a.got, ['IF1;']);
  emit('closed', { reason: 'IOException' });           // the USB link dropped
  assert.equal(a.closed(), 1);
  const b = mk(); failNext = true;                      // first reconnect attempt fails
  await assert.rejects(b.t.open());
  const c = mk(); await c.t.open();                     // second works
  const d = mk(); await d.t.open();                     // and another (a reconnect after no answer)
  data('IF2;');
  assert.deepEqual(a.got, ['IF1;']); assert.deepEqual(b.got, []); assert.deepEqual(c.got, []); assert.deepEqual(d.got, ['IF2;']);
  assert.equal(ls.length, 2, `listeners left: ${ls.length}`);
});
await t('a late close from an old connection does not close the new one', async () => {
  const before = closes;
  const old = mk(); await old.t.open();
  const now = mk(); await now.t.open();
  await old.t.close();
  assert.equal(closes, before, 'the plugin port was closed');
  data('TX0;'); assert.deepEqual(now.got, ['TX0;']);
  await now.t.close(); assert.equal(closes, before + 1);
  assert.equal(ls.length, 0);
});
await t('a closed event reaches only the current connection, once', async () => {
  const x = mk(); await x.t.open();
  const y = mk(); await y.t.open();
  emit('closed', { reason: 'x' }); emit('closed', { reason: 'again' });
  assert.equal(x.closed(), 0); assert.equal(y.closed(), 1);
});
if (fails) process.exit(1);
