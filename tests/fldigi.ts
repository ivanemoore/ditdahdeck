// fldigi bridge against a fake fldigi XML-RPC server.
import assert from 'node:assert/strict';
import { decodeRxData, FldigiBridge } from '../src/net/fldigi';
import type { Transport } from '../src/radio/types';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class FakeFldigi implements Transport {
  label = '127.0.0.1:7362'; onData: ((c: Uint8Array) => void) | null = null; onClose: (() => void) | null = null;
  modem = 'BPSK31'; carrier = 1000; trx = 'RX'; rx = ''; txq = ''; calls: string[] = []; private buf = '';
  async open() { /* connected */ }
  async close() { /* closed */ }
  async write(d: Uint8Array) {
    this.buf += new TextDecoder().decode(d);
    const he = this.buf.indexOf('\r\n\r\n'); if (he < 0) return;
    const len = Number(/Content-Length: (\d+)/.exec(this.buf)![1]);
    if (this.buf.length < he + 4 + len) return;
    const body = this.buf.slice(he + 4, he + 4 + len); this.buf = this.buf.slice(he + 4 + len);
    const method = /<methodName>(.*?)<\/methodName>/.exec(body)![1];
    const arg = /<param><value>(?:<\w+>)?([\s\S]*?)(?:<\/\w+>)?<\/value><\/param>/.exec(body)?.[1];
    this.calls.push(method);
    const v = (x: string) => `<value>${x}</value>`;
    let out = v('');
    switch (method) {
      case 'fldigi.version': out = v('4.2.05'); break;
      case 'modem.get_names': out = v(`<array><data>${['NULL', 'BPSK31', 'MFSK16', 'DOMX8', 'THOR16', 'MT63-1KS', 'SSB'].map((m) => v(m)).join('')}</data></array>`); break;
      case 'modem.get_name': out = v(this.modem); break;
      case 'modem.set_by_name': this.modem = arg!; out = v(this.modem); break;
      case 'modem.get_carrier': out = v(`<i4>${this.carrier}</i4>`); break;
      case 'modem.set_carrier': this.carrier = Number(arg); out = v(`<i4>${this.carrier}</i4>`); break;
      case 'modem.get_quality': out = v('<double>72.0</double>'); break;
      case 'main.get_trx_state': out = v(this.trx); break;
      case 'rx.get_data': out = v(`<base64>${Buffer.from(this.rx, 'utf8').toString('base64')}</base64>`); this.rx = ''; break;
      case 'text.add_tx': this.txq += arg!; break;
      case 'text.clear_tx': this.txq = ''; break;
      case 'main.tx': this.trx = 'TX'; setTimeout(() => { this.trx = 'RX'; }, 150); break;
      case 'main.abort': case 'main.rx': this.trx = 'RX'; break;
    }
    const xml = `<?xml version="1.0"?><methodResponse><params><param>${out}</param></params></methodResponse>`;
    const res = `HTTP/1.1 200 OK\r\nContent-Length: ${new TextEncoder().encode(xml).length}\r\n\r\n${xml}`;
    setTimeout(() => this.onData?.(new TextEncoder().encode(res)), 1);
  }
}

await t('rx.get_data base64 is decoded', () => {
  assert.equal(decodeRxData(Buffer.from('CQ de K7STY ü', 'utf8').toString('base64')), 'CQ de K7STY ü');
  assert.equal(decodeRxData(''), '');
});

await t('connects, lists modes (without the non-modes), follows text, carrier and TX state', async () => {
  const srv = new FakeFldigi();
  srv.rx = 'old text';
  const b = new FldigiBridge(srv, '127.0.0.1', { keyRadio: true, pollMs: 30 });
  let text = ''; const tx: boolean[] = [];
  b.onText = (s) => { text += s; }; b.onTx = (on) => tx.push(on);
  await b.connect();
  assert.equal(b.version, '4.2.05');
  assert.deepEqual(b.modems, ['BPSK31', 'MFSK16', 'DOMX8', 'THOR16', 'MT63-1KS']);
  assert.equal(b.modem, 'BPSK31'); assert.equal(b.carrier, 1000);
  srv.rx = 'CQ CQ de N0CALL';
  await sleep(150);
  assert.equal(text, 'CQ CQ de N0CALL', 'what was there before connecting is skipped');
  assert.equal(b.quality, 0.72);
  await b.setModem('THOR16'); await b.setCarrier(1234.4);
  assert.equal(srv.modem, 'THOR16'); assert.equal(srv.carrier, 1234);
  await b.send('N0CALL de K7STY');
  assert.equal(srv.txq, 'N0CALL de K7STY^r');
  await sleep(400);
  assert.deepEqual(tx, [true, false], 'TX on, then off when fldigi is back on receive');
  b.disconnect();
});

await t('abort stops a transmission', async () => {
  const srv = new FakeFldigi();
  const b = new FldigiBridge(srv, '127.0.0.1', { keyRadio: false, pollMs: 30 });
  await b.connect();
  await b.send('long text');
  await b.abort();
  assert.equal(srv.trx, 'RX');
  assert.ok(srv.calls.includes('main.abort'));
  b.disconnect();
});

await t('no fldigi: a clear message', async () => {
  const dead: Transport = { label: 'x', onData: null, onClose: null, open: async () => { throw new Error('connection refused'); }, close: async () => undefined, write: async () => undefined };
  const b = new FldigiBridge(dead, '127.0.0.1', { keyRadio: true });
  await assert.rejects(b.connect(), /Start fldigi first/);
});
console.log(fails ? `${fails} FAILED` : 'All fldigi tests passed');
process.exit(fails ? 1 : 0);
