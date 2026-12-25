// Icom CI-V, rigctld and FLRig drivers against simulated radios / servers.
import assert from 'node:assert/strict';
import { Icom, ICOM_MODELS } from '../src/radio/icom';
import { RigctldRadio, strengthLabel } from '../src/radio/rigctld';
import { FlrigRadio, flrigToMode, modeToFlrig } from '../src/radio/flrig';
import { encodeCall, parseResponse } from '../src/net/xmlrpc';
import { SimG90Transport } from '../src/transport/sim-g90';
import { SimQmxTransport } from '../src/transport/sim-qmx';
import { G90 } from '../src/radio/g90';
import { Qmx } from '../src/radio/qmx';
import type { Transport } from '../src/radio/types';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- a fake rigctld ----
class FakeRigctld implements Transport {
  label = 'localhost:4532'; onData: ((c: Uint8Array) => void) | null = null; onClose: (() => void) | null = null;
  f = 14074000; mode = 'PKTUSB'; ptt = 0; power = 0.5; sent: string[] = [];
  async open() { /* connected */ }
  async close() { /* closed */ }
  async write(d: Uint8Array) {
    const line = new TextDecoder().decode(d).trim();
    this.sent.push(line);
    const [c, ...a] = line.split(' ');
    const reply = (s: string) => setTimeout(() => this.onData?.(new TextEncoder().encode(`${s}\n`)), 2);
    switch (c) {
      case 'f': return reply(String(this.f));
      case 'F': this.f = Number(a[0]); return reply('RPRT 0');
      case 'm': return reply(`${this.mode}\n2400`);
      case 'M': this.mode = a[0]; return reply('RPRT 0');
      case 't': return reply(String(this.ptt));
      case 'T': this.ptt = Number(a[0]); return reply('RPRT 0');
      case 'l': return reply(a[0] === 'RFPOWER' ? String(this.power) : a[0] === 'STRENGTH' ? '-12' : a[0] === 'SWR' ? '1.3' : '0.4');
      case 'L': if (a[0] === 'RFPOWER') this.power = Number(a[1]); return reply('RPRT 0');
      case '\\get_info': return reply('IC-7300 test');
      case 'b': return reply('RPRT 0');
      default: return reply('RPRT -11');
    }
  }
}

// ---- a fake FLRig (HTTP + XML-RPC over the "TCP" transport) ----
class FakeFlrig implements Transport {
  label = 'localhost:12345'; onData: ((c: Uint8Array) => void) | null = null; onClose: (() => void) | null = null;
  vfo = 7074000; mode = 'DATA-U'; ptt = 0; power = 40; calls: string[] = []; private buf = '';
  async open() { /* connected */ }
  async close() { /* closed */ }
  async write(d: Uint8Array) {
    this.buf += new TextDecoder().decode(d);
    const he = this.buf.indexOf('\r\n\r\n'); if (he < 0) return;
    const len = Number(/Content-Length: (\d+)/.exec(this.buf)![1]);
    if (this.buf.length < he + 4 + len) return;
    const body = this.buf.slice(he + 4, he + 4 + len); this.buf = this.buf.slice(he + 4 + len);
    const method = /<methodName>(.*?)<\/methodName>/.exec(body)![1];
    const arg = /<param><value>(?:<\w+>)?(.*?)(?:<\/\w+>)?<\/value><\/param>/.exec(body)?.[1];
    this.calls.push(arg === undefined ? method : `${method}(${arg})`);
    const v = (x: string) => `<value>${x}</value>`;
    const out: Record<string, string> = {
      'rig.get_xcvr': v('FT-991A'), 'rig.get_modes': v(`<array><data>${['LSB', 'USB', 'CW-U', 'CW-L', 'FM', 'AM', 'DATA-L', 'DATA-U', 'RTTY-L'].map((m) => v(m)).join('')}</data></array>`),
      'rig.get_maxpwr': v('<i4>100</i4>'), 'rig.get_vfo': v(String(this.vfo)), 'rig.get_mode': v(this.mode), 'rig.get_ptt': v(`<i4>${this.ptt}</i4>`),
      'rig.get_smeter': v('<i4>50</i4>'), 'rig.get_power': v(`<i4>${this.power}</i4>`),
    };
    if (method === 'rig.set_vfo') this.vfo = Math.round(Number(arg));
    if (method === 'rig.set_mode') this.mode = arg!;
    if (method === 'rig.set_ptt') this.ptt = Number(arg);
    if (method === 'rig.set_power') this.power = Number(arg);
    const xml = `<?xml version="1.0"?><methodResponse><params><param>${out[method] ?? v('')}</param></params></methodResponse>`;
    const res = `HTTP/1.1 200 OK\r\nContent-Type: text/xml\r\nContent-Length: ${new TextEncoder().encode(xml).length}\r\n\r\n${xml}`;
    setTimeout(() => this.onData?.(new TextEncoder().encode(res)), 2);
  }
}

await t('XML-RPC encodes calls and parses answers, arrays and faults', () => {
  assert.match(encodeCall('rig.set_vfo', [14074000.5]), /<double>14074000.5<\/double>/);
  assert.match(encodeCall('rig.set_mode', ['USB']), /<string>USB<\/string>/);
  assert.equal(parseResponse('<methodResponse><params><param><value>14074000</value></param></params></methodResponse>'), '14074000');
  assert.deepEqual(parseResponse('<methodResponse><params><param><value><array><data><value>USB</value><value><string>LSB</string></value></data></array></value></param></params></methodResponse>'), ['USB', 'LSB']);
  assert.throws(() => parseResponse('<methodResponse><fault><value><struct><member><name>faultString</name><value><string>nope</string></value></member></struct></value></fault></methodResponse>'), /nope/);
});

await t('FLRig mode names map both ways', () => {
  assert.equal(flrigToMode('DATA-U'), 'DATA-U'); assert.equal(flrigToMode('USB-D'), 'DATA-U'); assert.equal(flrigToMode('CW-L'), 'CW-R'); assert.equal(flrigToMode('PKT-L'), 'DATA-L');
  assert.equal(modeToFlrig('DATA-U', ['LSB', 'USB', 'USB-D1']), 'USB-D1'); assert.equal(modeToFlrig('CW', ['CW-U', 'CW-L']), 'CW-U'); assert.equal(modeToFlrig('RTTY', ['USB']), null);
});

await t('rigctld: connects, reads, sets frequency, mode, power and PTT', async () => {
  const srv = new FakeRigctld();
  const r = new RigctldRadio(srv, { maxW: 100, pollMs: 40 });
  await r.connect();
  assert.equal(r.state.connected, true); assert.equal(r.state.freqHz, 14074000); assert.equal(r.state.mode, 'DATA-U'); assert.equal(r.state.powerW, 50);
  assert.match(r.state.model, /IC-7300 test/);
  await r.setFrequency(7030000); await r.setMode('CW-R'); await r.setPower(25); await r.setPtt(true);
  assert.equal(srv.f, 7030000); assert.equal(srv.mode, 'CWR'); assert.equal(srv.power, 0.25); assert.equal(srv.ptt, 1);
  await r.setPtt(false);
  await sleep(150);
  assert.equal(r.state.sLabel, 'S7');
  await r.disconnect();
});

await t('rigctld S-meter scale', () => {
  assert.equal(strengthLabel(0).label, 'S9'); assert.equal(strengthLabel(-54).label, 'S0'); assert.equal(strengthLabel(20).label, 'S9+20');
});

await t('FLRig: connects, lists modes, sets frequency, mode, power and PTT', async () => {
  const srv = new FakeFlrig();
  const r = new FlrigRadio(srv, 'localhost', 40);
  await r.connect();
  assert.equal(r.state.connected, true); assert.match(r.state.model, /FT-991A/); assert.equal(r.state.freqHz, 7074000); assert.equal(r.state.mode, 'DATA-U');
  assert.ok(r.caps.modes.includes('CW-R') && !r.caps.modes.includes('RTTY-R'));
  await r.setFrequency(14074000); await r.setMode('CW'); await r.setPower(20); await r.setPtt(true);
  assert.equal(srv.vfo, 14074000); assert.equal(srv.mode, 'CW-U'); assert.equal(srv.power, 20); assert.equal(srv.ptt, 1);
  await r.setPtt(false);
  await sleep(120);
  assert.equal(r.state.sLabel, 'S9');
  await r.disconnect();
});

await t('Icom: CI-V driver reads and sets (on the CI-V simulator)', async () => {
  const sim = new SimG90Transport();
  const r = new Icom(sim, ICOM_MODELS[0], { address: 0x70, pollMs: 50 });
  await r.connect();
  assert.equal(r.state.connected, true); assert.equal(r.state.model, 'Icom IC-7300'); assert.ok(r.state.freqHz > 0);
  await r.setFrequency(7074000);
  await sleep(120);
  assert.equal(r.state.freqHz, 7074000);
  await r.setPtt(true); assert.equal(r.state.tx, true); await r.setPtt(false);
  await r.disconnect();
});
await t('Icom reports the supply voltage', async () => {
  const sim = Object.assign(new SimG90Transport(), { vd: 130 });
  const r = new Icom(sim, ICOM_MODELS[0], { address: 0x70, pollMs: 20 });
  await r.connect(); await sleep(400);
  assert.equal(r.state.supplyV, 13.1);
  await r.disconnect();
});

await t('G90: voltage only when the radio answers the read', async () => {
  const quiet = new G90(new SimG90Transport(), { pollMs: 20 });
  await quiet.connect(); await sleep(150);
  assert.ok(quiet.state.supplyV == null);
  await quiet.disconnect();
  const talks = new G90(Object.assign(new SimG90Transport(), { vd: 140 }), { pollMs: 20 });
  await talks.connect();
  assert.equal(talks.state.supplyV, 13.3);
  await talks.disconnect();
});

await t('QMX: voltage from its menu when there is such an item, nothing otherwise', async () => {
  const plain = new Qmx(new SimQmxTransport(), { pollMs: 20 });
  await plain.connect(); await sleep(200);
  assert.ok(plain.state.supplyV == null);
  await plain.disconnect();
  const sim = new SimQmxTransport(); sim.voltMenu = true;
  const r = new Qmx(sim, { pollMs: 20 });
  await r.connect(); await sleep(400);
  assert.equal(r.state.supplyV, 12.4);
  await r.disconnect();
});
if (fails) process.exit(1);
