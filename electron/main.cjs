// DitDahDeck for macOS (Electron shell). Adds UDP, CORS-free HTTP and a serial-port chooser.
const { app, BrowserWindow, ipcMain, session, shell, dialog, Menu, Tray, Notification, nativeImage, powerSaveBlocker, powerMonitor, screen, crashReporter } = require('electron');
const path = require('path');
const fs = require('fs');
const dgram = require('dgram');
const net = require('net'); // TCP for rigctld, FLRig and fldigi (tcp-open below); it was missing, so those failed on every computer

// ---- Data folder: "DitDahDeck" (it was "RigDeck"). The first time, copy the old folder across; the old one stays
// as it was, as a backup. Lock files and caches aren't copied.
(() => {
  const appData = app.getPath('appData');
  const now = path.join(appData, 'DitDahDeck'), old = path.join(appData, 'RigDeck');
  try {
    if (!fs.existsSync(now) && fs.existsSync(old)) {
      fs.cpSync(old, now, { recursive: true, filter: (src) => !/Singleton(Lock|Cookie|Socket)|[\\/](Cache|Code Cache|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|ShaderCache|Crashpad)([\\/]|$)/.test(src) });
      fs.writeFileSync(path.join(now, 'moved-from-RigDeck.txt'), `Copied from ${old} on ${new Date().toISOString()}. The old folder can be deleted once DitDahDeck works.\n`);
    }
  } catch (e) { console.error('Moving the data folder failed; using the old one', e); app.setPath('userData', old); return; }
  app.setPath('userData', now);
})();

// Crash reports stay on this Mac (no uploads): ~/Library/Application Support/DitDahDeck/Crashpad.
crashReporter.start({ uploadToServer: false, compress: true });

// ---- No working graphics (some virtual machines): if the GPU process has failed before, start without it. The app
// draws fine in software; only the standard map needs WebGL, and it falls back to plain map tiles.
const noGpuFile = () => path.join(app.getPath('userData'), 'no-gpu');
if (process.argv.includes('--disable-gpu') || fs.existsSync(noGpuFile())) app.disableHardwareAcceleration();
let gpuFails = 0;
app.on('child-process-gone', (_e, d) => {
  if (d.type !== 'GPU' || d.reason === 'clean-exit' || app.getGPUFeatureStatus?.().gpu_compositing === 'disabled_software') return;
  if (++gpuFails < 2 || fs.existsSync(noGpuFile())) return;
  try { fs.writeFileSync(noGpuFile(), `The graphics process failed ${gpuFails} times (${d.reason}) on ${new Date().toISOString()}: DitDahDeck starts without hardware graphics. Delete this file to try them again.\n`); } catch { return; }
  app.relaunch(); app.exit(0);
});

// ---- One copy at a time: a second launch brings the first window forward (two would fight over the radio's port
// and the WSJT-X UDP ports).
if (!app.requestSingleInstanceLock()) { app.quit(); }
// Windows: the app's identity for notifications and the taskbar. It must match the installer's (appId in package.json),
// or Windows shows no notifications from the app (or files them under "electron.app").
if (process.platform === 'win32') app.setAppUserModelId('com.ditdahdeck.app');
/** An ADIF file named on the command line: a path, or (from a Linux desktop's "%U") a file:// address. */
function adifArg(argv) {
  const a = argv.find((x) => /\.(adi|adif)$/i.test(x) && !x.startsWith('-'));
  if (!a) return '';
  if (!/^file:\/\//i.test(a)) return a;
  try { return require('url').fileURLToPath(a); } catch { return ''; }
}
app.on('second-instance', (_e, argv) => {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  const f = adifArg(argv.slice(1));
  if (f) openAdif(f);
});

let win;
let quitting = false, unkeyedForQuit = false;
let pendingSerialCallback = null;
const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
udp.bind(() => {
  try { udp.setMulticastTTL(1); udp.setMulticastLoopback(true); udp.setBroadcast(true); } catch {}
});

// ---- Window size and place, remembered between launches (only if that spot is still on a screen).
const stateFile = () => path.join(app.getPath('userData'), 'window.json');
function loadBounds() {
  // Never bigger than the screen it opens on (a size saved on a big monitor, then opened on a 13" MacBook's screen).
  const fit = (b, d = screen.getPrimaryDisplay()) => ({ ...b, width: Math.min(b.width || 1200, d.workArea.width), height: Math.min(b.height || 900, d.workArea.height) });
  try {
    const b = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    const d = screen.getAllDisplays().find((x) => { const a = x.workArea; return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80; });
    return d ? fit(b, d) : fit({ width: b.width, height: b.height, maximized: b.maximized, fullScreen: b.fullScreen });
  } catch { return fit({ width: 1200, height: 900 }); }
}
let saveTimer = null;
function saveBounds() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    const b = win.isMaximized() || win.isFullScreen() ? (loadBounds()) : win.getBounds();
    try { fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized(), fullScreen: win.isFullScreen() })); } catch { /* read-only */ }
  }, 400);
}

function createWindow() {
  const b = loadBounds();
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width || 1200, height: b.height || 900, minWidth: 380, backgroundColor: '#0f1419',
    title: 'DitDahDeck', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: false,
      // Keep full speed behind other windows or minimized: FT8 timing, radio polling and spot refreshes.
      backgroundThrottling: false,
    },
  });
  if (b.maximized) win.maximize();
  if (b.fullScreen) win.setFullScreen(true);
  win.once('ready-to-show', () => win.show());
  // If the page never reports ready (graphics trouble in a VM), show the window anyway rather than nothing at all.
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) win.show(); }, 6000);
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, saveBounds);

  // Closing or quitting: tell the page to stop transmitting first (PTT off, FT8/CW/voice stopped), then go.
  win.on('close', (e) => {
    saveBounds();
    if (unkeyedForQuit) return;
    e.preventDefault();
    unkeyThen(() => { unkeyedForQuit = true; win.close(); });
  });
  win.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return;
    try { fs.writeFileSync(path.join(app.getPath('userData'), 'last-crash.json'), JSON.stringify({ at: new Date().toISOString(), reason: d.reason, exitCode: d.exitCode, version: app.getVersion() })); } catch { /* ignore */ }
    if (!quitting) setTimeout(() => { if (win && !win.isDestroyed()) win.reload(); }, 1000);
  });

  const ses = win.webContents.session;
  // Web Serial: Electron asks the app to choose; forward the list to the UI's own picker.
  ses.on('select-serial-port', (event, portList, _wc, callback) => {
    event.preventDefault();
    pendingSerialCallback = callback;
    win.webContents.send('serial-port-list', portList.map((p) => ({
      portId: p.portId, portName: p.portName, displayName: p.displayName,
      vendorId: p.vendorId, productId: p.productId,
    })));
  });
  ses.setPermissionCheckHandler((_wc, permission) => ['serial', 'media', 'wake-lock', 'geolocation', 'clipboard-sanitized-write'].includes(permission));
  ses.setDevicePermissionHandler((details) => details.deviceType === 'serial');
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'wake-lock', 'notifications', 'geolocation', 'clipboard-sanitized-write'].includes(permission)));

  // OpenStreetMap's and OpenFreeMap's tile policies ask apps to identify themselves; file:// pages send no Referer.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://tile.openstreetmap.org/*', 'https://tiles.openfreemap.org/*'] }, (details, cb) => {
    details.requestHeaders['User-Agent'] = `DitDahDeck/${app.getVersion()} (Electron)`;
    details.requestHeaders['Referer'] = 'https://github.com/ivanemoore/ditdahdeck';
    cb({ requestHeaders: details.requestHeaders });
  });

  // External links open in the default browser, but only web and email links: nothing else gets handed to macOS.
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  // The window itself never leaves DitDahDeck's own page (a stray link opens in the browser instead).
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file://') || (process.env.DITDAHDECK_DEV_URL && url.startsWith(process.env.DITDAHDECK_DEV_URL))) return;
    e.preventDefault();
    openOutside(url);
  });
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());

  const dev = process.env.DITDAHDECK_DEV_URL || process.env.RIGDECK_DEV_URL;
  if (dev) win.loadURL(dev);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.on('serial-port-chosen', (_e, portId) => {
  if (pendingSerialCallback) { pendingSerialCallback(portId || ''); pendingSerialCallback = null; }
});

/** Short telnet session with a DX cluster: log in with the callsign, send the lines, return the text that came back. */
ipcMain.handle('cluster-telnet', (_e, host, port, login, lines) => new Promise((resolve, reject) => {
  const so = net.createConnection({ host: String(host), port: Number(port) || 23 });
  let out = '', step = 0, timer = null;
  const done = () => { clearTimeout(timer); try { so.write('bye\r\n'); } catch { /* closed */ } setTimeout(() => so.destroy(), 300); resolve(out); };
  const next = () => {
    clearTimeout(timer);
    if (step === 0) { so.write(String(login) + '\r\n'); step = 1; timer = setTimeout(next, 3000); return; }
    const i = step - 1;
    if (i < lines.length) { so.write(String(lines[i]) + '\r\n'); step++; timer = setTimeout(next, 2500); return; }
    done();
  };
  so.setTimeout(15000, () => { so.destroy(); out ? resolve(out) : reject(new Error('Cluster timed out')); });
  so.on('connect', () => { timer = setTimeout(next, 2500); });
  so.on('data', (d) => {
    const t = d.toString('latin1'); out += t;
    if (step === 0 && /login:|call:|callsign/i.test(t)) next();
    else if (step === 1 && />\s*$/.test(t)) next();
  });
  so.on('error', (e) => reject(new Error(`Cluster connection failed: ${e.message}`)));
  so.on('close', () => { clearTimeout(timer); resolve(out); });
}));
// ---- TCP connections (rigctld, FLRig and fldigi XML-RPC): opened by the page, data both ways ----
const tcpSocks = new Map();
let tcpNext = 1;
ipcMain.handle('tcp-open', (e, host, port) => new Promise((resolve, reject) => {
  const id = tcpNext++;
  const so = net.createConnection({ host: String(host), port: Number(port) });
  const wc = e.sender;
  let ok = false;
  so.setNoDelay(true);
  so.setTimeout(8000, () => { if (!ok) so.destroy(new Error('Connection timed out')); });
  so.on('connect', () => { ok = true; so.setTimeout(0); tcpSocks.set(id, so); resolve(id); });
  so.on('data', (d) => { if (!wc.isDestroyed()) wc.send('tcp-data', id, Array.from(d)); });
  so.on('close', () => { tcpSocks.delete(id); if (ok && !wc.isDestroyed()) wc.send('tcp-closed', id); });
  so.on('error', (err) => { if (!ok) reject(err); });
}));
ipcMain.handle('tcp-write', (_e, id, data) => new Promise((resolve, reject) => {
  const so = tcpSocks.get(id);
  if (!so) { reject(new Error('Not connected')); return; }
  so.write(Buffer.from(data), (err) => (err ? reject(err) : resolve()));
}));
ipcMain.handle('tcp-close', (_e, id) => { const so = tcpSocks.get(id); if (so) so.end(); tcpSocks.delete(id); });

ipcMain.handle('udp-send', (_e, host, port, data) => new Promise((resolve, reject) => {
  udp.send(Buffer.from(data), port, host, (err) => (err ? reject(err) : resolve()));
}));

/**
 * Web requests from the main process go through Chromium's network stack (Electron's net.fetch), like a browser:
 * the system's proxy settings and certificates, and a quick fallback to IPv4 when IPv6 doesn't work. Node's own
 * fetch tried IPv6 first and timed out after 10 s on networks with broken IPv6 (seen on Linux: "Connect Timeout
 * Error … api.pota.app:443"). Node's fetch stays as the fallback if net.fetch itself fails.
 */
async function webFetch(url, opts = {}) {
  try { return await require('electron').net.fetch(url, { ...opts, bypassCustomProtocolHandlers: true }); }
  catch (e) { if (e && e.name === 'AbortError') throw e; return fetch(url, opts); }
}

ipcMain.handle('http-get', async (_e, url) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await webFetch(url, { headers: { Accept: 'application/json', 'User-Agent': `DitDahDeck/${app.getVersion()}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
});

// A binary download (the USI island map, a KMZ): https only, at most 20 MB.
ipcMain.handle('http-get-bytes', async (_e, url) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await webFetch(url, { headers: { 'User-Agent': `DitDahDeck/${app.getVersion()}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) throw new Error('Too big');
  return buf;
});

ipcMain.handle('http-post', async (_e, url, body, headers) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await webFetch(url, { method: 'POST', body, headers: { ...headers, 'User-Agent': `DitDahDeck/${app.getVersion()}` } });
  return { status: res.status, text: await res.text() };
});

ipcMain.handle('http-request', async (_e, method, url, headers, body) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await webFetch(url, { method, body, headers: { 'User-Agent': `DitDahDeck/${app.getVersion()}`, ...headers } });
  // The Date header too: the clock check uses it.
  return { status: res.status, text: await res.text(), date: res.headers.get('date') || undefined };
});

// LoTW: sign + upload with the TQSL command line (TQSL must be installed and have a station location set up).
const TQSL_PATHS = {
  darwin: ['/Applications/TrustedQSL/tqsl.app/Contents/MacOS/tqsl', '/Applications/tqsl.app/Contents/MacOS/tqsl'],
  win32: ['C:\\Program Files (x86)\\TrustedQSL\\tqsl.exe', 'C:\\Program Files\\TrustedQSL\\tqsl.exe'],
  linux: ['/usr/bin/tqsl', '/usr/local/bin/tqsl'],
};
/** TQSL's station locations (name + callsign certificate each uses), read from its station_data file. */
ipcMain.handle('tqsl-locations', async () => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const dirs = process.platform === 'darwin' ? [path.join(os.homedir(), 'Library', 'Application Support', 'TrustedQSL'), path.join(os.homedir(), '.tqsl')]
    : process.platform === 'win32' ? [path.join(process.env.APPDATA || '', 'TrustedQSL')] : [path.join(os.homedir(), '.tqsl')];
  for (const d of dirs) {
    try {
      const xml = fs.readFileSync(path.join(d, 'station_data'), 'utf8');
      const out = [];
      for (const m of xml.matchAll(/<StationData\s+name="([^"]*)"[^>]*>([\s\S]*?)<\/StationData>/g)) {
        const call = (m[2].match(/<CALL>([^<]*)<\/CALL>/i) || [])[1] || '';
        const grid = (m[2].match(/<GRIDSQUARE>([^<]*)<\/GRIDSQUARE>/i) || [])[1] || '';
        out.push({ name: m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'), call, grid });
      }
      return { found: true, dir: d, locations: out };
    } catch { /* try next */ }
  }
  return { found: false, dir: '', locations: [] };
});
ipcMain.handle('tqsl-sign', async (_e, adif, opts) => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const { execFile } = require('child_process');
  const exe = [opts && opts.path, ...(TQSL_PATHS[process.platform] || [])].filter(Boolean).find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  if (!exe) return { code: -1, out: 'TQSL not found', found: false };
  const file = path.join(os.tmpdir(), `ditdahdeck-lotw-${Date.now()}.adi`);
  fs.writeFileSync(file, String(adif));
  // -d no date dialog, -u sign and upload, -a compliant = skip duplicates, -l station location, -c callsign certificate;
  // the log file; and -x (batch mode, exit when done) LAST, as TQSL requires. TQSL signs with your callsign
  // certificate. No password is ever put on the command line (other programs could read it there): a certificate
  // with a password is signed "in TQSL" instead (interactive), where TQSL asks for it in its own window.
  const interactive = !!(opts && opts.interactive);
  const args = ['-d', '-u', '-a', 'compliant'];
  if (opts && opts.location) args.push('-l', String(opts.location));
  if (opts && opts.call) args.push('-c', String(opts.call).toUpperCase());
  args.push(file);
  if (!interactive) args.push('-x');
  return await new Promise((resolve) => {
    execFile(exe, args, { timeout: interactive ? 600000 : 180000 }, (err, stdout, stderr) => {
      try { fs.unlinkSync(file); } catch { /* ignore */ }
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : -2) : 0, out: `${stdout || ''}${stderr || ''}`.slice(-2000), found: true });
    });
  });
});

// Listen for companion apps (WSJT-X / JS8Call) on local UDP ports and pass datagrams to the UI.
const listeners = new Map();
ipcMain.handle('udp-listen', (_e, ports) => {
  const want = new Set((ports || []).map(Number).filter((p) => p > 1023 && p < 65536));
  for (const [port, sock] of listeners) if (!want.has(port)) { try { sock.close(); } catch {} listeners.delete(port); }
  const errors = [];
  for (const port of want) {
    if (listeners.has(port)) continue;
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('message', (msg, rinfo) => { if (win && !win.isDestroyed()) win.webContents.send('udp-packet', port, Array.from(msg), rinfo.address); });
    sock.on('error', (err) => { errors.push(`${port}: ${err.message}`); try { sock.close(); } catch {} listeners.delete(port); });
    sock.bind(port, '0.0.0.0');
    listeners.set(port, sock);
  }
  return { listening: [...listeners.keys()], errors };
});

// Offline US callsign database from the FCC weekly license file.
ipcMain.handle('fcc-build', async (e) => {
  const { buildFccDatabase } = require('./fcc.cjs');
  const r = await buildFccDatabase((m) => { try { e.sender.send('fcc-progress', m); } catch {} });
  return { gz: new Uint8Array(r.gz), count: r.count };
});

// ---- Log backups: plain files in a folder the user picks (default Documents/DitDahDeck Backups) ----
const backupDefaultDir = () => path.join(app.getPath('documents'), 'DitDahDeck Backups');
ipcMain.handle('backup-default-dir', () => backupDefaultDir());
ipcMain.handle('backup-choose-dir', async (_e, current) => {
  const r = await dialog.showOpenDialog(win, { title: 'Folder for log backups', defaultPath: current || backupDefaultDir(), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths.length ? '' : r.filePaths[0];
});
/** Write the files, then keep only the newest `keep` backups of each kind (files named <prefix>-YYYY-MM-DD…). */
ipcMain.handle('backup-write', async (_e, dir, files, keep) => {
  const fs = require('fs');
  const folder = String(dir || backupDefaultDir());
  fs.mkdirSync(folder, { recursive: true });
  const written = [];
  for (const f of files) {
    const name = path.basename(String(f.name)); // never outside the folder
    fs.writeFileSync(path.join(folder, name), String(f.text), 'utf8');
    written.push(name);
  }
  const n = Math.max(1, Number(keep) || 30);
  for (const prefix of new Set(written.map((w) => w.replace(/-\d{4}-\d{2}-\d{2}.*$/, '')))) {
    const mine = fs.readdirSync(folder).filter((x) => x.startsWith(prefix + '-') && /-\d{4}-\d{2}-\d{2}/.test(x)).sort();
    for (const old of mine.slice(0, Math.max(0, mine.length - n))) { try { fs.unlinkSync(path.join(folder, old)); } catch {} }
  }
  return { dir: folder, written };
});
ipcMain.handle('open-folder', (_e, dir) => shell.openPath(String(dir || backupDefaultDir())));
/** Save one text file where the user chooses (diagnostics). */
// ---- Transmit watchdog, outside the page ----
// While the radio is transmitting, the page sends a heartbeat every second. If they stop for 10 s (the page is hung),
// the page is ended and reloaded: that releases the serial port (RTS/DTR PTT drops at once), and the reloaded page
// reconnects and sends PTT off (CAT PTT). A note is left so it can say what happened.
let txOn = false, txBeatAt = 0;
const TX_RESET_FILE = () => path.join(app.getPath('userData'), 'tx-reset.json');
ipcMain.on('tx-beat', (_e, on) => { txOn = !!on; txBeatAt = Date.now(); });
ipcMain.handle('tx-reset-taken', () => {
  try { const v = JSON.parse(fs.readFileSync(TX_RESET_FILE(), 'utf8')); fs.unlinkSync(TX_RESET_FILE()); return v; } catch { return null; }
});
setInterval(() => {
  if (!txOn || Date.now() - txBeatAt < 10_000 || !win || win.isDestroyed() || quitting) return;
  txOn = false;
  try { fs.writeFileSync(TX_RESET_FILE(), JSON.stringify({ at: new Date().toISOString(), silentMs: Date.now() - txBeatAt })); } catch { /* ignore */ }
  console.error('Transmit watchdog: the page stopped answering while transmitting; restarting it to release PTT');
  try { win.webContents.forcefullyCrashRenderer(); } catch { try { win.reload(); } catch { /* ignore */ } }
}, 2000);

ipcMain.handle('save-text-as', async (_e, name, text) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(String(name))) });
  if (r.canceled || !r.filePath) return '';
  require('fs').writeFileSync(r.filePath, String(text), 'utf8');
  return r.filePath;
});

/** Save several text files into one folder the user picks. Names were checked in the app; files already there are
 *  replaced or kept (the new one gets " (2)") as the user says. */
ipcMain.handle('save-files-to', async (_e, files) => {
  const fs = require('fs');
  const pick = await dialog.showOpenDialog(win, {
    title: `Save ${files.length} files`, buttonLabel: 'Save here', defaultPath: app.getPath('downloads'),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (pick.canceled || !pick.filePaths[0]) return { dir: '', written: [] };
  const dir = pick.filePaths[0];
  const list = files.map((f) => ({ name: path.basename(String(f.name)), text: String(f.text) }));
  const clash = list.filter((f) => fs.existsSync(path.join(dir, f.name))).map((f) => f.name);
  let mode = 'replace';
  if (clash.length) {
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Replace', 'Keep both', 'Cancel'], defaultId: 1, cancelId: 2,
      message: clash.length === 1 ? `${clash[0]} is already in that folder.` : `${clash.length} of these files are already in that folder.`,
      detail: clash.slice(0, 8).join('\n') + (clash.length > 8 ? `\n… and ${clash.length - 8} more` : ''),
    });
    if (r.response === 2) return { dir: '', written: [] };
    mode = r.response === 0 ? 'replace' : 'keep';
  }
  const written = [];
  for (const f of list) {
    let name = f.name;
    if (mode === 'keep' && fs.existsSync(path.join(dir, name))) {
      const ext = path.extname(name), stem = name.slice(0, name.length - ext.length);
      let k = 2;
      while (fs.existsSync(path.join(dir, `${stem} (${k})${ext}`))) k++;
      name = `${stem} (${k})${ext}`;
    }
    fs.writeFileSync(path.join(dir, name), f.text, 'utf8');
    written.push(name);
  }
  return { dir, written };
});

function openOutside(url) {
  try {
    const u = new URL(String(url));
    if (['https:', 'http:', 'mailto:'].includes(u.protocol)) void shell.openExternal(u.href);
  } catch { /* not a URL */ }
}

/** Ask the page to unkey everything, then carry on (at most 1.5 s, so a stuck page can't stop the quit). */
let unkeyWaiters = [];
function unkeyThen(next) {
  if (!win || win.isDestroyed() || win.webContents.isCrashed()) { next(); return; }
  unkeyWaiters.push(next);
  if (unkeyWaiters.length > 1) return;
  const go = () => { const w = unkeyWaiters; unkeyWaiters = []; clearTimeout(t); w.forEach((f) => f()); };
  const t = setTimeout(go, 1500);
  ipcMain.once('unkeyed', go);
  win.webContents.send('unkey', 'quit');
}
app.on('before-quit', (e) => {
  quitting = true;
  if (unkeyedForQuit) return;
  e.preventDefault();
  unkeyThen(() => { unkeyedForQuit = true; app.quit(); });
});

// ---- Keep running while the radio is connected or decoding: no App Nap, and the Mac may still sleep the display.
let blockId = -1;
ipcMain.on('power-block', (_e, on) => {
  if (on && blockId < 0) blockId = powerSaveBlocker.start('prevent-app-suspension');
  if (!on && blockId >= 0) { powerSaveBlocker.stop(blockId); blockId = -1; }
});

// ---- Opening ADIF files from Finder, the Dock or a drag onto the Dock icon.
let pendingFiles = [];
function openAdif(file) {
  try {
    const st = fs.statSync(file);
    if (st.size > 50 * 1024 * 1024) { dialog.showErrorBox('File too big', `${path.basename(file)} is over 50 MB.`); return; }
    const item = { name: path.basename(file), text: fs.readFileSync(file, 'utf8') };
    if (win && !win.isDestroyed() && pageReady) win.webContents.send('open-file', item); else pendingFiles.push(item);
  } catch (e) { dialog.showErrorBox("Couldn't open the file", String(e.message || e)); }
}
let pageReady = false;
ipcMain.on('page-ready', () => { pageReady = true; for (const f of pendingFiles.splice(0)) win.webContents.send('open-file', f); });
app.on('open-file', (e, file) => { e.preventDefault(); openAdif(file); });
// Windows and Linux: an .adi double-clicked while DitDahDeck isn't running comes in on the command line (the Mac uses
// open-file above, and a second launch goes to second-instance).
if (process.platform !== 'darwin') {
  const f = adifArg(process.argv.slice(1));
  if (f) app.whenReady().then(() => openAdif(f));
}

// ---- Dock: QSO count badge, and a bounce for alerts.
// Windows and Linux: a number on the taskbar icon where the desktop supports it, and a flashing taskbar button.
ipcMain.on('badge', (_e, text) => {
  if (app.dock) app.dock.setBadge(String(text || ''));
  else if (process.platform === 'linux') { try { app.setBadgeCount(Number(text) || 0); } catch { /* not supported */ } }
});
ipcMain.on('attention', () => {
  if (!win || win.isFocused()) return;
  if (app.dock) app.dock.bounce('informational'); else win.flashFrame(true);
});

// ---- Notifications with buttons (Tune / Show) for spot alerts.
const shown = new Set();
ipcMain.on('notify', (_e, o) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: String(o.title), body: String(o.body), silent: true, actions: (o.actions || []).map((t) => ({ type: 'button', text: String(t) })) });
  shown.add(n);
  const back = (action) => { if (win && !win.isDestroyed()) { win.show(); win.focus(); win.webContents.send('notify-action', o.tag || '', action); } };
  n.on('click', () => back(-1));
  n.on('action', (_ev, i) => back(i));
  n.on('close', () => shown.delete(n));
  n.show();
});

// ---- Menu bar mini view: frequency, mode and the activation's count, with Spot me and Log.
let tray = null, trayState = null;
function trayMenu() {
  const s = trayState || {};
  const send = (a) => () => { if (win) { if (a !== 'spotme') { win.show(); win.focus(); } win.webContents.send('menu', a); } };
  return Menu.buildFromTemplate([
    { label: s.line || 'DitDahDeck', enabled: false },
    ...(s.activating ? [{ label: s.activating, enabled: false }] : []),
    { type: 'separator' },
    { label: 'Spot me…', click: send('spotme'), enabled: !!s.canSpot },
    { label: 'Log a QSO', click: send('focus-call') },
    { label: s.connected ? 'Disconnect the radio' : 'Connect the radio', click: send('connect') },
    { label: 'Stop transmitting', click: send('unkey'), enabled: !!s.connected },
    { type: 'separator' },
    { label: 'Show DitDahDeck', click: () => { if (win) { win.show(); win.focus(); } } },
    { label: 'Quit DitDahDeck', role: 'quit' },
  ]);
}
ipcMain.on('tray', (_e, st) => {
  if (!st || !st.on) { if (tray) { tray.destroy(); tray = null; } return; }
  trayState = st;
  if (!tray) {
    // The Mac's menu bar wants a black template image it can recolour; Windows and Linux trays show the app icon.
    const mac = process.platform === 'darwin';
    const img = nativeImage.createFromPath(path.join(__dirname, mac ? 'trayTemplate.png' : 'trayIcon.png'));
    if (mac) img.setTemplateImage(true);
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    tray.setToolTip('DitDahDeck');
    // Windows and Linux: a left click shows the window (the menu is on a right click there); on a Mac a click opens the menu.
    if (process.platform !== 'darwin') tray.on('click', () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } });
  }
  if (process.platform === 'darwin') tray.setTitle(st.title || '', { fontType: 'monospacedDigit' });
  else tray.setToolTip(st.title ? `DitDahDeck · ${st.title}` : 'DitDahDeck');
  tray.setContextMenu(trayMenu());
});

// ---- First-run checks: TQSL, and the serial ports the computer can see (a radio with no port usually needs a
// driver; on Linux, a port it can't open means the user isn't in the serial group yet). Windows ports are listed by
// the port chooser instead.
ipcMain.handle('mac-checks', () => {
  const tqsl = (TQSL_PATHS[process.platform] || []).find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || '';
  let ports = [], denied = [];
  const want = process.platform === 'darwin' ? /^cu\./ : process.platform === 'linux' ? /^tty(USB|ACM)\d+$/ : null;
  if (want) try { ports = fs.readdirSync('/dev').filter((n) => want.test(n) && !/Bluetooth-Incoming-Port|debug-console/i.test(n)); } catch { /* no /dev */ }
  if (process.platform === 'linux') denied = ports.filter((n) => { try { fs.accessSync(`/dev/${n}`, fs.constants.R_OK | fs.constants.W_OK); return false; } catch { return true; } });
  let distro = '';
  if (process.platform === 'linux') try { distro = (/^PRETTY_NAME="?([^"\n]+)/m.exec(fs.readFileSync('/etc/os-release', 'utf8')) || [])[1] || ''; } catch { /* unknown */ }
  return { tqsl, ports, denied, distro, platform: process.platform, arch: process.arch, os: process.getSystemVersion ? process.getSystemVersion() : '', version: app.getVersion(), electron: process.versions.electron };
});
ipcMain.handle('last-crash', () => {
  const f = path.join(app.getPath('userData'), 'last-crash.json');
  try { const c = JSON.parse(fs.readFileSync(f, 'utf8')); fs.unlinkSync(f); return c; } catch { return null; }
});
ipcMain.handle('open-path', (_e, which) => {
  const dirs = { crashes: path.join(app.getPath('userData'), 'Crashpad'), data: app.getPath('userData') };
  if (dirs[which]) return shell.openPath(dirs[which]);
  return '';
});

// ---- Google sign-in for Drive sync (OAuth for installed apps: the system browser, a one-time local address to come
// back to, and PKCE). The refresh token is kept encrypted with the Mac's Keychain (Electron safeStorage).
const { safeStorage } = require('electron');
const googleFile = () => path.join(app.getPath('userData'), 'google-signin.bin');
// Electron's asynchronous safeStorage (the synchronous calls are deprecated and warned about at start-up). Files saved
// by earlier versions with encryptString still decrypt; one saved in plain text (no Keychain) still reads.
async function loadGoogle() {
  let raw;
  try { raw = fs.readFileSync(googleFile()); } catch { return null; }
  try {
    if (await safeStorage.isAsyncEncryptionAvailable()) {
      const r = await safeStorage.decryptStringAsync(raw);
      const o = JSON.parse(r.result);
      if (r.shouldReEncrypt) await saveGoogle(o).catch(() => undefined); // the key was rotated: save it again
      return o;
    }
  } catch { /* not encrypted (saved without the Keychain), or unreadable: try plain text */ }
  try { return JSON.parse(raw.toString('utf8')); } catch { return null; }
}
async function saveGoogle(o) {
  const text = JSON.stringify(o);
  const data = (await safeStorage.isAsyncEncryptionAvailable()) ? await safeStorage.encryptStringAsync(text) : Buffer.from(text, 'utf8');
  fs.writeFileSync(googleFile(), data, { mode: 0o600 });
}
let accessCache = null;   // { token, email, until }
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const emailFromIdToken = (idt) => { try { return JSON.parse(Buffer.from(idt.split('.')[1], 'base64').toString('utf8')).email || ''; } catch { return ''; } };
async function tokenRequest(params) {
  const res = await webFetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error_description || j.error || `Google sign-in failed (${res.status})`);
  return j;
}
// Google lets people sign in with the Drive box left unticked: the token then works, but not for Drive.
const NO_DRIVE = 'Google Drive access wasn\'t allowed. Try again, and on Google\'s page tick the box for Google Drive.';
const hasScope = (j, scope) => !j.scope || j.scope.split(' ').includes(scope);
function browserSignIn(clientId, clientSecret, scope) {
  const http = require('http'), crypto = require('crypto');
  const verifier = b64url(crypto.randomBytes(32)), challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/') { res.writeHead(404); res.end(); return; }
      const page = (msg) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset="utf-8"><title>DitDahDeck</title><body style="font:16px -apple-system,sans-serif;padding:40px;background:#0f1419;color:#e6edf3"><h2>DitDahDeck</h2><p>${msg}</p></body>`); };
      if (u.searchParams.get('state') !== state) { page('That sign-in link is out of date. Start again from DitDahDeck.'); return; }
      const code = u.searchParams.get('code');
      if (!code) { page('Sign-in was cancelled. You can close this tab.'); done(new Error('Sign-in was cancelled')); return; }
      try {
        const j = await tokenRequest({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier });
        if (!hasScope(j, scope)) throw new Error(NO_DRIVE);
        if (!j.refresh_token) throw new Error('Google didn\'t give DitDahDeck lasting access; try again.');
        const email = emailFromIdToken(j.id_token || '');
        await saveGoogle({ refresh: j.refresh_token, email, clientId });
        accessCache = { token: j.access_token, email, until: Date.now() + (j.expires_in - 60) * 1000 };
        page('Signed in. You can close this tab and go back to DitDahDeck.');
        done(null, { token: j.access_token, email });
      } catch (e) {
        page(e.message === NO_DRIVE ? 'DitDahDeck can\'t sync yet: Google Drive access wasn\'t allowed. Go back to DitDahDeck, try again, and tick the box for Google Drive.'
          : 'Sign-in didn\'t work. Go back to DitDahDeck and try again.');
        done(e);
      }
      if (win && !win.isDestroyed()) { win.show(); win.focus(); }
    });
    let redirect = '';
    const timer = setTimeout(() => done(new Error('Google sign-in timed out')), 5 * 60_000);
    function done(err, val) { clearTimeout(timer); server.close(); if (err) reject(err); else resolve(val); }
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${server.address().port}`;
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: `openid email ${scope}`,
        code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', state }).toString();
      void shell.openExternal(url.href);
    });
  });
}
ipcMain.handle('google-token', async (_e, interactive, clientId, clientSecret, scope) => {
  if (!clientId) throw new Error('Sync isn\'t set up in this build of DitDahDeck yet.');
  if (accessCache && accessCache.until > Date.now()) return { token: accessCache.token, email: accessCache.email };
  const saved = await loadGoogle();
  if (saved && saved.refresh && saved.clientId === clientId) {
    let noDrive = false;   // signed in earlier without Drive access: ask again (Sync now) rather than reuse it
    try {
      const j = await tokenRequest({ refresh_token: saved.refresh, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' });
      noDrive = !hasScope(j, scope);
      if (noDrive) throw new Error(NO_DRIVE);
      accessCache = { token: j.access_token, email: saved.email, until: Date.now() + (j.expires_in - 60) * 1000 };
      return { token: j.access_token, email: saved.email };
    } catch (e) { if (!interactive) throw noDrive ? e : new Error('Google sign-in expired'); }
  }
  if (!interactive) throw new Error('Not signed in to Google');
  return browserSignIn(clientId, clientSecret, scope);
});
ipcMain.handle('google-signout', async () => {
  const saved = await loadGoogle();
  accessCache = null;
  try { fs.unlinkSync(googleFile()); } catch { /* not there */ }
  if (saved && saved.refresh) { try { await webFetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(saved.refresh)}`, { method: 'POST' }); } catch { /* offline */ } }
});

// ---- The menu bar. Every item sends an action to the page (the same ones the keyboard shortcuts use elsewhere).
/** Shortcuts the user changed (action → keys as the page writes them: "L", "Shift+S", "↓"). */
let menuKeys = {};
ipcMain.on('menu-keys', (_e, m) => {
  menuKeys = {};
  for (const [k, v] of Object.entries(m || {})) if (typeof k === 'string' && typeof v === 'string' && /^(Shift\+)?([A-Z0-9]|[.,\/;'\[\]\\=\-`]|↑|↓|Enter)$/.test(v)) menuKeys[k] = v;
  buildMenu();
});
function buildMenu() {
  const a = (action) => () => { if (win) win.webContents.send('menu', action); };
  /** The accelerator for an action: the user's keys if changed, else the default. */
  const acc = (action, def) => (menuKeys[action] ? `CmdOrCtrl+${menuKeys[action].replace('↓', 'Down').replace('↑', 'Up')}` : def);
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ label: 'DitDahDeck', submenu: [
      { label: 'About DitDahDeck', click: a('about') },
      { label: 'Check for Updates…', click: a('check-updates') },
      { type: 'separator' },
      { label: 'Settings…', accelerator: 'Cmd+,', click: a('settings') },
      { type: 'separator' },
      { role: 'services' }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
      { role: 'quit' },
    ] }] : []),
    { label: 'File', submenu: [
      { label: 'Import ADIF…', accelerator: 'CmdOrCtrl+I', click: a('import') },
      { label: 'Export ADIF…', accelerator: 'CmdOrCtrl+E', click: a('export') },
      { label: 'Export Cabrillo…', accelerator: 'CmdOrCtrl+Shift+E', click: a('cabrillo') },
      { label: 'Activation Log Files…', accelerator: 'CmdOrCtrl+Shift+A', click: a('actfiles') },
      { type: 'separator' },
      { label: 'Back Up the Log Now', click: a('backup') },
      ...(isMac ? [] : [{ type: 'separator' }, { label: 'Settings…', accelerator: 'Ctrl+,', click: a('settings') }, { role: 'quit' }]),
    ] },
    { label: 'Edit', submenu: [
      { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: a('undo') }, { role: 'redo' }, { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      { type: 'separator' },
      { label: 'Find a Call', accelerator: acc('find', 'CmdOrCtrl+F'), click: a('find') },
    ] },
    { label: 'Radio', submenu: [
      { label: 'Connect / Disconnect', accelerator: acc('connect', 'CmdOrCtrl+K'), click: a('connect') },
      { label: 'Stop Transmitting', accelerator: acc('unkey', 'CmdOrCtrl+.'), click: a('unkey') },
      { type: 'separator' },
      { label: 'Band Up', accelerator: acc('band-up', 'CmdOrCtrl+]'), click: a('band-up') },
      { label: 'Band Down', accelerator: acc('band-down', 'CmdOrCtrl+['), click: a('band-down') },
      { label: 'Type a Frequency…', accelerator: acc('keypad', 'CmdOrCtrl+G'), click: a('keypad') },
      { type: 'separator' },
      { label: 'Next Spot', accelerator: acc('next-spot', 'CmdOrCtrl+Down'), click: a('next-spot') },
      { label: 'Previous Spot', accelerator: acc('prev-spot', 'CmdOrCtrl+Up'), click: a('prev-spot') },
    ] },
    { label: 'Log', submenu: [
      { label: 'Call Box', accelerator: acc('focus-call', 'CmdOrCtrl+L'), click: a('focus-call') },
      { label: 'Log the QSO', accelerator: acc('log', 'CmdOrCtrl+Enter'), click: a('log') },
      { label: 'Spot Me…', accelerator: acc('spotme', 'CmdOrCtrl+Shift+S'), click: a('spotme') },
    ] },
    { label: 'View', submenu: [
      { label: 'Spots', accelerator: 'CmdOrCtrl+1', click: a('view-spots') },
      { label: 'Map', accelerator: 'CmdOrCtrl+2', click: a('view-map') },
      { label: 'Logbook', accelerator: 'CmdOrCtrl+3', click: a('view-log') },
      { label: 'Calendar', accelerator: 'CmdOrCtrl+4', click: a('view-cal') },
      { label: 'Waterfall', accelerator: 'CmdOrCtrl+5', click: a('view-wf') },
      { label: 'Activate', accelerator: 'CmdOrCtrl+6', click: a('view-act') },
      { label: 'Digital', accelerator: 'CmdOrCtrl+7', click: a('view-digi') },
      { label: 'SSB', accelerator: 'CmdOrCtrl+8', click: a('view-ssb') },
      { label: 'CW', accelerator: 'CmdOrCtrl+9', click: a('view-cw') },
      { type: 'separator' },
      { label: 'Sunlight Mode', click: a('sunlight') },
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
      { role: 'togglefullscreen' },
      ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }, { role: 'reload' }]),
    ] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'DitDahDeck How-To', click: a('howto') },
      { label: 'Keyboard Shortcuts', accelerator: 'CmdOrCtrl+/', click: a('shortcuts') },
      { type: 'separator' },
      { label: 'Report a Problem…', click: a('diagnostics') },
      { label: 'Show Crash Reports', click: () => shell.openPath(path.join(app.getPath('userData'), 'Crashpad')) },
      ...(isMac ? [] : [{ type: 'separator' }, { label: 'Check for Updates…', click: a('check-updates') }, { label: 'About DitDahDeck', click: a('about') }]),
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  // The Mac is going to sleep: stop transmitting first (the USB port goes away while asleep).
  powerMonitor.on('suspend', () => { if (win && !win.isDestroyed()) win.webContents.send('unkey', 'sleep'); });
  app.on('activate', () => { if (win && !win.isDestroyed()) win.show(); else createWindow(); });
});
app.on('window-all-closed', () => app.quit());
