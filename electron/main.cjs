// DitDahDeck for macOS (Electron shell). Adds UDP, CORS-free HTTP and a serial-port chooser.
const { app, BrowserWindow, ipcMain, session, shell, dialog } = require('electron');
const path = require('path');
const dgram = require('dgram');

// The app was called RigDeck before; keep using its data folder so settings and logs carry over.
app.setPath('userData', path.join(app.getPath('appData'), 'RigDeck'));

let win;
let pendingSerialCallback = null;
const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
udp.bind(() => {
  try { udp.setMulticastTTL(1); udp.setMulticastLoopback(true); udp.setBroadcast(true); } catch {}
});

function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 900, minWidth: 380, backgroundColor: '#0f1419',
    title: 'DitDahDeck',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: false },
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
  ses.setPermissionCheckHandler((_wc, permission) => ['serial', 'media', 'wake-lock', 'geolocation'].includes(permission));
  ses.setDevicePermissionHandler((details) => details.deviceType === 'serial');
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'wake-lock', 'notifications', 'geolocation'].includes(permission)));

  // OpenStreetMap's tile policy asks apps to identify themselves; file:// pages send no Referer.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://tile.openstreetmap.org/*'] }, (details, cb) => {
    details.requestHeaders['User-Agent'] = `DitDahDeck/${app.getVersion()} (Electron)`;
    details.requestHeaders['Referer'] = 'https://rigdeck.app/';
    cb({ requestHeaders: details.requestHeaders });
  });

  // External links open in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });

  if (process.env.RIGDECK_DEV_URL) win.loadURL(process.env.RIGDECK_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.on('serial-port-chosen', (_e, portId) => {
  if (pendingSerialCallback) { pendingSerialCallback(portId || ''); pendingSerialCallback = null; }
});

/** Short telnet session with a DX cluster: log in with the callsign, send the lines, return the text that came back. */
ipcMain.handle('cluster-telnet', (_e, host, port, login, lines) => new Promise((resolve, reject) => {
  const net = require('net');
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
ipcMain.handle('udp-send', (_e, host, port, data) => new Promise((resolve, reject) => {
  udp.send(Buffer.from(data), port, host, (err) => (err ? reject(err) : resolve()));
}));

ipcMain.handle('http-get', async (_e, url) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': `DitDahDeck/${app.getVersion()}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
});

ipcMain.handle('http-post', async (_e, url, body, headers) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await fetch(url, { method: 'POST', body, headers: { ...headers, 'User-Agent': `DitDahDeck/${app.getVersion()}` } });
  return { status: res.status, text: await res.text() };
});

ipcMain.handle('http-request', async (_e, method, url, headers, body) => {
  if (!/^https:\/\//.test(url)) throw new Error('Only https URLs are allowed');
  const res = await fetch(url, { method, body, headers: { 'User-Agent': `DitDahDeck/${app.getVersion()}`, ...headers } });
  return { status: res.status, text: await res.text() };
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
  // -d no date dialog, -u sign and upload, -a compliant = skip duplicates, -l station location, -c callsign certificate,
  // -p certificate password; the log file; and -x (batch mode, exit when done) LAST, as TQSL requires.
  const args = ['-d', '-u', '-a', 'compliant'];
  if (opts && opts.location) args.push('-l', String(opts.location));
  if (opts && opts.call) args.push('-c', String(opts.call).toUpperCase());
  if (opts && opts.password) args.push('-p', String(opts.password));
  args.push(file, '-x');
  return await new Promise((resolve) => {
    execFile(exe, args, { timeout: 180000 }, (err, stdout, stderr) => {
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

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
