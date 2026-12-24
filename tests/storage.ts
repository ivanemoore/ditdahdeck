// Save-file check and the full log in IndexedDB (fake IndexedDB and localStorage).
import 'fake-indexeddb/auto';
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)); }, removeItem: (k: string) => mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const { checkQsos, setAsideKeys } = await import('../src/storecheck');
const c = checkQsos([{ id: 'a', call: 'K1A', timeOn: '2026-01-01T00:00:00Z', freqHz: '14074000', mode: 'FT8', rstSent: '', rstRcvd: '', myCall: 'K7STY' }, { call: '', timeOn: 'x' }, { id: 'a', call: 'K2B', timeOn: '2026-01-02T00:00:00Z', freqHz: 7e6 }, 42]);
ok(c.qsos.length === 2 && c.bad.length === 2 && c.repaired === 2 && c.qsos[0].freqHz === 14074000 && c.qsos[1].id !== 'a', 'repairs text frequency and duplicate id, sets aside records with no call or time');
const mk = (i: number) => ({ id: `q${i}`, call: `K${i}`, timeOn: new Date(Date.UTC(2020, 0, 1) + i * 60_000).toISOString(), freqHz: 14e6, mode: 'SSB', rstSent: '59', rstRcvd: '59', myCall: 'K7STY' });
// Session 1: 6000 QSOs saved.
let m = await import('../src/log/qso?s1');
let q = m.loadLog();
await m.loadFullLog(q);
const big = Array.from({ length: 6000 }, (_, i) => mk(i));
m.saveLog(big);
await new Promise((r) => setTimeout(r, 50));
ok(JSON.parse(mem.get('ditdahdeck.log.v1')!).length === 5000, 'the quick copy keeps the newest 5000');
// Session 2: the quick copy has 5000, the full log comes back from IndexedDB, even after a change at start-up.
m = await import('../src/log/qso?s2');
q = m.loadLog();
ok(q.length === 5000, 'quick load: 5000');
m.saveLog(q); // a start-up change (e.g. distances filled in) before the full log is read
const full = await m.loadFullLog(q);
ok(full?.length === 6000, `full log restored: ${full?.length}`);
m.saveLog(full!);
await new Promise((r) => setTimeout(r, 50));
// Session 3: still 6000.
m = await import('../src/log/qso?s3');
q = m.loadLog();
const f3 = await m.loadFullLog(q);
ok((f3 ?? q).length === 6000, 'still 6000 next time');
// Unreadable quick copy: set aside, full copy used.
mem.set('ditdahdeck.log.v1', '{oops');
m = await import('../src/log/qso?s4');
q = m.loadLog();
const f4 = await m.loadFullLog(q);
ok(q.length === 0 && f4?.length === 6000 && setAsideKeys().some((k) => k.startsWith('ditdahdeck.log.v1.unreadable')), 'unreadable quick copy set aside, full log used');
// Unreadable settings: defaults, copy kept.
mem.set('ditdahdeck.settings.v1', 'not json');
const st = await import('../src/settings?s5');
const s = st.load();
ok(s.activations.length === 0 && !!st.settingsLoadNote && setAsideKeys().some((k) => k.startsWith('ditdahdeck.settings.v1.unreadable')), 'unreadable settings kept aside');
if (failed) process.exit(1);
console.log('All storage tests passed');
