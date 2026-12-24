import assert from 'node:assert/strict';
import { downloadLotw, downloadQrz, parseQrzReply } from '../src/net/logbooks';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };
const rec = (i: number) => `<call:5>W${i}ABC<qso_date:8>20250101<time_on:4>12${String(i % 60).padStart(2, '0')}<band:3>20m<mode:2>CW<app_qrzlog_logid:4>${1000 + i}<eor>`;
const esc = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;');

await t('QRZ reply: fields and the escaped ADIF', () => {
  const r = parseQrzReply(`RESULT=OK&COUNT=1&LOGIDS=1001&ADIF=${esc(rec(1))}`);
  assert.equal(r.fields.RESULT, 'OK'); assert.equal(r.fields.COUNT, '1');
  assert.ok(r.adif.startsWith('<call:5>W1ABC'));
});
await t('QRZ download pages through a big logbook', async () => {
  const pages: string[] = [];
  (globalThis as { fetch: unknown }).fetch = async (_u: string, o: { body: string }) => {
    const after = Number(/AFTERLOGID%3A(\d+)/.exec(o.body)![1]);
    pages.push(String(after));
    const ids = Array.from({ length: 600 }, (_, i) => 1000 + i).filter((id) => id >= after).slice(0, 250);
    return { status: 200, text: async () => `RESULT=OK&COUNT=600&ADIF=${esc(ids.map((id) => rec(id - 1000)).join(''))}` };
  };
  const got = await downloadQrz('KEY', () => {});
  assert.equal(got.length, 600);
  assert.deepEqual(pages, ['0', '1250', '1500']);
});
await t('QRZ without a subscription says so', async () => {
  (globalThis as { fetch: unknown }).fetch = async () => ({ status: 200, text: async () => 'RESULT=FAIL&REASON=fetch requires a subscription' });
  await assert.rejects(() => downloadQrz('KEY', () => {}), /subscription/);
});
await t('LoTW: every uploaded QSO, and a wrong password is reported', async () => {
  (globalThis as { fetch: unknown }).fetch = async (u: string) => {
    assert.match(u, /qso_qsl=no/);
    return { status: 200, text: async () => `ARRL Logbook of the World<eoh>${rec(1)}${rec(2)}` };
  };
  assert.equal((await downloadLotw('K7STY', 'x')).length, 2);
  (globalThis as { fetch: unknown }).fetch = async () => ({ status: 200, text: async () => '<html>Username/password incorrect</html>' });
  await assert.rejects(() => downloadLotw('K7STY', 'bad'), /username\/password/);
});
if (fails) process.exit(1);
