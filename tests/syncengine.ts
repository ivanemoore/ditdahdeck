// Two devices syncing through a stand-in Google Drive (in memory), end to end through src/sync/engine.ts.
import assert from 'node:assert/strict';
const g = globalThis as unknown as Record<string, unknown>;
g.document = { addEventListener() {}, visibilityState: 'visible' };
g.window = { addEventListener() {} };
g.setInterval = (() => 0) as unknown;
const mkLs = () => { const m = new Map<string, string>(); return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
g.localStorage = mkLs();
const { initSync, setPass } = await import('../src/sync/engine');
type Qso = import('../src/log/qso').Qso;

// The stand-in Drive: files by name, a version number that goes up on every write.
const files = new Map<string, { id: string; text: string; version: number; modifiedTime: string }>();
let writes = 0;
const drive = {
  token: async () => ({ token: 't', email: 'k7sty@example.com' }),
  find: async (_t: string, name: string) => { const f = files.get(name); return f ? { id: f.id, version: String(f.version), modifiedTime: f.modifiedTime } : null; },
  version: async (_t: string, id: string) => String([...files.values()].find((f) => f.id === id)!.version),
  read: async (_t: string, id: string) => [...files.values()].find((f) => f.id === id)!.text,
  write: async (_t: string, name: string, text: string) => {
    writes++;
    const f = files.get(name);
    const nf = { id: f?.id ?? `id-${name}`, text, version: (f?.version ?? 0) + 1, modifiedTime: new Date().toISOString() };
    files.set(name, nf);
    return { id: nf.id, version: String(nf.version), modifiedTime: nf.modifiedTime };
  },
};

function device(name: string, settings: Record<string, unknown>, qsos: Qso[]) {
  const ls = mkLs();
  const dev = {
    name, ls, qsos, settings: { ...settings, sync: { on: true, device: name, secrets: false, email: '', lastAt: 0, lastNote: '' } } as Record<string, unknown> & { sync: { on: boolean; device: string; secrets: boolean; email: string; lastAt: number; lastNote: string } },
    hist: { qsos: [] as Qso[], files: [] as { name: string; count: number; at: string }[] },
  };
  g.localStorage = ls;
  const sync = initSync({
    settings: () => dev.settings, saveSettings: () => {}, qsos: () => dev.qsos, setQsos: (l) => { dev.qsos = l; },
    settingsChanged: () => {}, storesChanged: () => {}, history: async () => dev.hist, setHistory: async (h) => { dev.hist = h; },
    defaultDevice: name, drive, ready: () => ({ log: true, hist: true }),
  });
  return { dev, sync, run: async () => { g.localStorage = ls; const r = await sync.now(); return r; }, track: () => { g.localStorage = ls; sync.track(); } };
}
const q = (id: string, call: string, t: string): Qso => ({ id, call, timeOn: t, freqHz: 14062000, mode: 'CW' } as Qso);

let fails = 0;
const t = async (n: string, f: () => Promise<void>) => { try { await f(); console.log('ok  ', n); } catch (e) { fails++; console.log('FAIL', n, (e as Error).message); } };

// Drive keeps earlier versions of each file: the stand-in keeps every write.
const revs = new Map<string, string[]>();
const write0 = drive.write;
drive.write = async (t: string, name: string, text: string) => { const r = await write0(t, name, text); revs.set(r.id, [...(revs.get(r.id) ?? []), text]); return r; };
(drive as Record<string, unknown>).revisions = async (_t: string, id: string) => (revs.get(id) ?? []).map((_, i) => ({ id: String(i), modifiedTime: new Date().toISOString() })).reverse();
(drive as Record<string, unknown>).readRevision = async (_t: string, id: string, rev: string) => revs.get(id)![Number(rev)];

const mac = device('Mac', { myCall: 'K7STY', rig: 'ft710', uploads: { qrzKey: 'MAC-KEY' } }, [q('a', 'W1AW', '2026-12-20T10:00:00Z')]);
const phone = device('Phone', { myCall: 'K7STY', rig: 'qmx', uploads: {} }, []);

await t('first device puts its log in Drive; second gets it', async () => {
  await mac.run();
  const r = await phone.run();
  assert.equal(r.added, 1);
  assert.deepEqual(phone.dev.qsos.map((x) => x.id), ['a']);
  assert.equal(phone.dev.settings.rig, 'qmx', 'the radio stays per device');
  assert.equal((phone.dev.settings.uploads as Record<string, string>).qrzKey, undefined, 'no passwords without the passphrase setting');
});
await t('both log while apart; after syncing both have everything', async () => {
  mac.dev.qsos = [...mac.dev.qsos, q('m', 'VE3AAA', '2026-12-21T10:00:00Z')]; mac.track();
  phone.dev.qsos = [...phone.dev.qsos, q('p', 'JA1BBB', '2026-12-21T09:00:00Z')]; phone.track();
  await mac.run(); await phone.run(); await mac.run();
  assert.deepEqual(mac.dev.qsos.map((x) => x.id), ['a', 'p', 'm']);
  assert.deepEqual(phone.dev.qsos.map((x) => x.id), ['a', 'p', 'm']);
});
await t('a deletion on the phone reaches the Mac', async () => {
  await new Promise((r) => setTimeout(r, 5));
  phone.dev.qsos = phone.dev.qsos.filter((x) => x.id !== 'm'); phone.track();
  await phone.run(); await mac.run();
  assert.deepEqual(mac.dev.qsos.map((x) => x.id), ['a', 'p']);
});
await t('nothing changed: no write to Drive', async () => {
  const before = writes;
  await mac.run(); await phone.run();
  assert.equal(writes, before);
});
await t('passwords: only travel locked, and arrive with the right passphrase', async () => {
  mac.dev.settings.sync.secrets = true; g.localStorage = mac.dev.ls; setPass('dit dah dit');
  await mac.run();
  assert.ok(!files.get('ditdahdeck-sync.json')!.text.includes('MAC-KEY'), 'never in the clear in Drive');
  assert.ok(JSON.parse(files.get('ditdahdeck-sync.json')!.text).secrets, 'sealed passwords are in Drive');
  phone.dev.settings.sync.secrets = true; g.localStorage = phone.dev.ls; setPass('wrong one');
  const bad = await phone.run();
  assert.match(bad.note, /passphrase/);
  assert.equal((phone.dev.settings.uploads as Record<string, string>).qrzKey, undefined);
  g.localStorage = phone.dev.ls; setPass('dit dah dit');
  await phone.run();
  assert.equal((phone.dev.settings.uploads as Record<string, string>).qrzKey, 'MAC-KEY');
});
await t('a shared setting changed on the phone reaches the Mac (and keeps the Mac\'s radio)', async () => {
  await new Promise((r) => setTimeout(r, 5));
  phone.dev.settings.myCall = 'K7STY/P'; phone.track();
  await phone.run(); await mac.run();
  assert.equal(mac.dev.settings.myCall, 'K7STY/P');
  assert.equal(mac.dev.settings.rig, 'ft710');
});
await t('imported logs on one device survive another device joining with none (the 0.52 bug)', async () => {
  mac.dev.hist = { qsos: [q('h1', 'DL1ABC', '2025-05-01T10:00:00Z'), q('h2', 'G4XYZ', '2025-05-02T10:00:00Z')], files: [{ name: 'polo.adi', count: 2, at: '2025-05-03T00:00:00Z' }] };
  await mac.run();
  const tablet = device('Tablet', { myCall: 'N0CALL', rig: 'g90', alerts: { calls: [] } }, []);
  await tablet.run(); await mac.run();
  assert.equal(mac.dev.hist.qsos.length, 2, 'the Mac keeps its imported logs');
  assert.equal(tablet.dev.hist.qsos.length, 2, 'the tablet gets them');
  assert.equal(tablet.dev.settings.myCall, 'K7STY/P', 'a new device takes the shared settings instead of overwriting them with its own');
  assert.equal(mac.dev.settings.myCall, 'K7STY/P');
});
await t('the same ADIF imported on two devices isn\'t doubled', async () => {
  phone.dev.hist = { qsos: [{ ...q('other-id', 'DL1ABC', '2025-05-01T10:00:00Z') }], files: [] };
  await phone.run(); await mac.run();
  assert.equal(phone.dev.hist.qsos.length, 2);
  assert.equal(mac.dev.hist.qsos.length, 2);
});
await t('imported QSOs wiped by the old sync come back from Drive\'s earlier versions', async () => {
  // What 0.52 left behind: a history file with the imported QSOs in an earlier version and none now.
  files.set('ditdahdeck-history.json', { id: 'hid', text: JSON.stringify({ mod: 2, history: { qsos: [], files: [] } }), version: 9, modifiedTime: new Date().toISOString() });
  revs.set('hid', [JSON.stringify({ mod: 1, history: { qsos: [q('x', 'JA9AAA', '2024-01-01T00:00:00Z'), q('y', 'VK2BBB', '2024-01-02T00:00:00Z')], files: [] } }), JSON.stringify({ mod: 2, history: { qsos: [], files: [] } })]);
  g.localStorage = mac.dev.ls;
  const r = await mac.sync.recoverImported();
  assert.equal(r.added, 2);
  assert.ok(mac.dev.hist.qsos.some((x) => x.call === 'JA9AAA'));
  await mac.run(); await phone.run();
  assert.ok(phone.dev.hist.qsos.some((x) => x.call === 'VK2BBB'), 'and spread to the other devices');
});
if (fails) process.exit(1);
process.exit(0);
