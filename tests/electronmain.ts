// The desktop app's main process (electron/main.cjs), loaded with a stand-in for Electron: every call the page makes
// (electron/preload.cjs) has a handler, TCP connections work, and the Google sign-in file reads in each form it may
// be saved in. Found in the Mac review (Dec 2026): tcp-open used `net` without loading it, so rigctld, FLRig and fldigi
// failed on every computer. See docs/QA-TESTS.md.
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const require = createRequire(import.meta.url);
const Module = require('node:module') as { _load: (req: string, ...rest: unknown[]) => unknown };

const dir = mkdtempSync(join(tmpdir(), 'ddd-main-'));
const handlers: Record<string, (...a: unknown[]) => unknown> = {};
const sent: unknown[][] = [];
let enc = true; // the stand-in Keychain is available
const fetches: string[] = [];
const ready: (() => void)[] = [];
let aumid = '';
const errorBoxes: string[] = [];
const errorText: string[] = [];
const fake = {
  app: {
    getPath: () => dir, setPath: () => undefined, requestSingleInstanceLock: () => true, on: () => undefined, quit: () => undefined,
    whenReady: () => ({ then: (f: () => void) => { ready.push(f); return { catch: () => undefined }; } }), isPackaged: true, setAppUserModelId: (id: string) => { aumid = id; }, getVersion: () => '0.0.0-test', disableHardwareAcceleration: () => undefined,
  },
  ipcMain: { handle: (n: string, f: (...a: unknown[]) => unknown) => { handlers[n] = f; }, on: () => undefined, once: () => undefined },
  crashReporter: { start: () => undefined },
  BrowserWindow: class {}, session: {}, shell: { openExternal: () => undefined, openPath: () => undefined }, dialog: { showErrorBox: (t: string, m: string) => { errorBoxes.push(t); errorText.push(m); } }, Menu: {}, Tray: class {},
  Notification: { isSupported: () => false }, nativeImage: {}, powerSaveBlocker: {}, powerMonitor: { on: () => undefined }, screen: { getAllDisplays: () => [] },
  net: { fetch: async (url: string) => { fetches.push(url); return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600, scope: 'drive' }), { status: 200 }); } },
  // Stand-in Keychain: "encrypts" by reversing the bytes after a marker.
  safeStorage: {
    isAsyncEncryptionAvailable: async () => enc,
    encryptStringAsync: async (t: string) => Buffer.concat([Buffer.from('ENC:'), Buffer.from(t).reverse()]),
    decryptStringAsync: async (b: Buffer) => { if (!b.subarray(0, 4).equals(Buffer.from('ENC:'))) throw new Error('not encrypted'); return { result: Buffer.from(b.subarray(4)).reverse().toString(), shouldReEncrypt: false }; },
  },
};
const orig = Module._load;
Module._load = function (req: string, ...rest: unknown[]) { return req === 'electron' ? fake : orig.call(this, req, ...rest); };
require('../electron/main.cjs');
// (the stand-in stays: main.cjs also loads 'electron' later, e.g. for net.fetch)
const ev = { sender: { isDestroyed: () => false, send: (...a: unknown[]) => sent.push(a) } };

// Every ipcRenderer.invoke in the preload has a handler in main.
const preload = readFileSync(new URL('../electron/preload.cjs', import.meta.url), 'utf8');
const invoked = [...preload.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1]);
const missing = invoked.filter((n) => !handlers[n]);
ok(invoked.length > 20 && !missing.length, `every call from the page has a handler (${invoked.length}${missing.length ? `; missing: ${missing.join(', ')}` : ''})`);

// TCP (rigctld, FLRig, fldigi): open, send, receive, close, against a local echo server.
{
  const srv = createServer((so) => so.on('data', (d) => so.write(Buffer.concat([Buffer.from('echo:'), d]))));
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  try {
    const id = (await handlers['tcp-open'](ev, '127.0.0.1', port)) as number;
    ok(typeof id === 'number', 'TCP connection opens');
    await handlers['tcp-write']({}, id, Array.from(Buffer.from('f\n')));
    await new Promise((r) => setTimeout(r, 200));
    const got = sent.filter((a) => a[0] === 'tcp-data').map((a) => Buffer.from(a[2] as number[]).toString()).join('');
    ok(got === 'echo:f\n', `TCP data comes back to the page (${JSON.stringify(got)})`);
    await handlers['tcp-close']({}, id);
  } catch (e) { ok(false, `TCP: ${(e as Error).message}`); }
  srv.close();
  await handlers['tcp-open'](ev, '127.0.0.1', 1).then(() => ok(false, 'a refused connection fails'), () => ok(true, 'a refused connection fails'));
}

// Google sign-in file: saved encrypted (async safeStorage), or by an earlier version in plain text, it still reads.
{
  const file = join(dir, 'google-signin.bin');
  const saved = { refresh: 'r1', email: 'n0xyz@example.com', clientId: 'cid' };
  writeFileSync(file, Buffer.concat([Buffer.from('ENC:'), Buffer.from(JSON.stringify(saved)).reverse()]));
  const a = (await handlers['google-token']({}, false, 'cid', 'sec', 'drive')) as { token: string; email: string };
  ok(a.token === 'tok' && a.email === saved.email, 'encrypted sign-in file reads (async safeStorage)');
  writeFileSync(file, JSON.stringify({ ...saved, email: 'plain@example.com' }));
  await handlers['google-signout']({}); // also clears the cached token
  writeFileSync(file, JSON.stringify({ ...saved, email: 'plain@example.com' }));
  const b = (await handlers['google-token']({}, false, 'cid', 'sec', 'drive')) as { email: string };
  ok(b.email === 'plain@example.com', 'a sign-in file saved in plain text (no Keychain) still reads');
  ok(fetches.some((u) => u.includes('oauth2.googleapis.com/token')), 'the token request went through the app\'s network stack (mocked)');
}

// Windows (Dec 2026 review): the notification identity matches the installer's appId, and an .adi double-clicked
// while the app isn't running (it arrives on the command line) is opened. Loaded again as if on Windows.
{
  const appId = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).build.appId;
  const plat = Object.getOwnPropertyDescriptor(process, 'platform')!;
  Object.defineProperty(process, 'platform', { value: 'win32' });
  const argv = process.argv;
  // As a Linux desktop passes it (%U): a file:// address, with a space in the name.
  process.argv = [...argv, '--no-sandbox', 'file://' + join(dir, 'missing%20log.adi')];
  ready.length = 0;
  delete require.cache[require.resolve('../electron/main.cjs')];
  require('../electron/main.cjs');
  process.argv = argv;
  Object.defineProperty(process, 'platform', plat);
  ok(aumid === appId, `Windows app identity matches the installer (${aumid} / ${appId})`);
  ready[0]?.();
  ok(errorBoxes.some((t) => /open the file/i.test(t)), 'an .adi on the command line at start-up is opened (here: missing, so it says so)');
  ok(errorText.some((m) => m.includes('missing log.adi')), `a file:// address (Linux desktops) is turned into the file's path (${errorText.join(' | ').slice(0, 120)})`);
}

console.log(fail ? `${fail} FAILED` : 'All main-process tests passed');
process.exit(fail ? 1 : 0);
