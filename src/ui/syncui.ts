// Settings → Sync & backup: Google Drive sync between your devices, the optional passphrase
// for passwords and API keys, and exporting / importing a settings file.
import { platform } from '../platform';
import { syncConfigured } from '../sync/config';
import { seal, unseal } from '../sync/crypto';
import { googleSignOut } from '../sync/drive';
import { getPass, setPass, type SyncSettings } from '../sync/engine';
import { DEVICE_KEYS, publicSettings, secretPaths, setPath, SYNC_STORES, withLocalSecrets, type Sealed } from '../sync/state';

type Obj = Record<string, unknown>;
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface SyncUiDeps {
  pane: HTMLElement;
  settings: () => Obj & { sync: SyncSettings };
  save: () => void;
  sync: { now(interactive?: boolean): Promise<{ note: string }>; turnOn(): Promise<{ note: string }>; onStatus(f: (busy: boolean, note: string) => void): void; recoverImported(): Promise<{ added: number; found: number; from: string }> };
  saveFiles: (files: { name: string; text: string }[]) => Promise<void>;
  flash: (msg: string, warn?: boolean) => void;
  version: string;
  /** Before the screen restarts to use imported settings: stop transmitting, save. */
  beforeRestart: () => Promise<void>;
}

/** Saved lists that go in a settings file (not the log's upload/confirmation records: those belong with the log). */
const FILE_STORES = Object.keys(SYNC_STORES).filter((k) => !/uploads|conf/.test(k));

export function initSyncUi(d: SyncUiDeps) {
  const S = () => d.settings().sync;
  const ok = syncConfigured(platform);
  const sec = document.createElement('div');
  sec.innerHTML = `<h3 id="syncHead">Sync between your devices</h3>
    <p class="hint">Keeps your log and settings the same on your phone, tablet and computer through a hidden DitDahDeck folder in
      <b>your own</b> Google Drive. Only DitDahDeck can see that folder, and it can't see anything else in your Drive.
      Radio settings (the radio, port, audio devices) and screen layout stay with each device.</p>
    <div id="syncOff" class="row"><button type="button" class="sm primary" id="syncOn">Sync with Google Drive…</button><span class="hint" id="syncWhy"></span></div>
    <div id="syncOnBox" hidden>
      <div class="row"><span class="grow" id="syncWho"></span><button type="button" class="sm" id="syncNow">Sync now</button><button type="button" class="sm" id="syncStop">Turn off</button></div>
      <div class="row"><label class="grow">This device's name <input id="syncDev" placeholder="e.g. Mac, Phone, Tablet" maxlength="40" /></label></div>
      <p class="hint" id="syncNote"></p>
      <div class="row"><button type="button" class="sm" id="syncRecover">Recover imported logs…</button><span class="hint">Brings back imported QSOs (from other apps' ADIF files) that an earlier sync removed, from the copies Google Drive keeps for about 30 days.</span></div>
    </div>
    <h4>Passwords and API keys</h4>
    <label><span><input type="checkbox" id="syncSecrets" /> Also sync passwords and API keys, locked with a passphrase</span></label>
    <div class="row" id="syncPassRow">
      <label class="grow">Passphrase <input id="syncPass" type="password" autocomplete="new-password" placeholder="the same on all your devices" /></label>
      <button type="button" class="sm" id="syncPassShow">Show</button>
    </div>
    <p class="hint">You choose the passphrase, and it never leaves your devices: type the same one on each device once.
      Your passwords and keys are locked with it before they go to Google Drive (or into a settings file), so nobody without
      it can read them, not Google and not the DitDahDeck developer. If you forget it, nothing is lost except that you type
      the passwords again on the new device. Leave this off and passwords simply stay on each device.</p>
    <h3>Settings file</h3>
    <div class="row">
      <button type="button" class="sm" id="cfgExport">Export settings…</button>
      <button type="button" class="sm" id="cfgImport">Import settings…</button>
      <input type="file" id="cfgFile" accept=".json,application/json" hidden />
      <label><span><input type="checkbox" id="cfgSecrets" /> Include passwords and API keys (locked with the passphrase)</span></label>
    </div>
    <p class="hint">A file with your settings and saved lists (trips, plans, park lists, calendar choices), to keep as a backup
      or to set up another device by hand. Your log is backed up separately (Log backups above, or Logbook ⋯ → Export ADIF).</p>`;
  d.pane.append(...sec.children);
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  function render() {
    const s = S();
    $('syncOff').hidden = s.on;
    $('syncOnBox').hidden = !s.on;
    ($('syncOn') as HTMLButtonElement).disabled = !ok;
    $('syncWhy').textContent = ok ? '' : platform === 'web' ? 'Sync needs the DitDahDeck app (desktop or Android).' : 'Sync isn\'t set up in this version yet.';
    $('syncWho').textContent = s.email ? `Signed in as ${s.email}` : 'Signed in to Google';
    ($('syncDev') as HTMLInputElement).value = s.device;
    $('syncNote').textContent = `${s.lastAt ? `Last synced ${new Date(s.lastAt).toLocaleString()}. ` : ''}${s.lastNote}`;
    ($('syncSecrets') as HTMLInputElement).checked = s.secrets;
    ($('syncPass') as HTMLInputElement).value = getPass();
    $('syncPassRow').hidden = !s.secrets && !($('cfgSecrets') as HTMLInputElement).checked;
  }
  d.sync.onStatus((busy, note) => {
    ($('syncNow') as HTMLButtonElement).disabled = busy;
    $('syncNote').textContent = busy ? 'Syncing…' : `${S().lastAt ? `Last synced ${new Date(S().lastAt).toLocaleString()}. ` : ''}${note}`;
  });
  render();

  $('syncOn').addEventListener('click', async () => {
    $('syncWhy').textContent = 'A Google sign-in opens: pick your account and allow DitDahDeck its own Drive folder…';
    try { const r = await d.sync.turnOn(); d.flash(`Sync is on. ${r.note}`); }
    catch (e) { S().on = false; d.save(); d.flash(`Sync didn't start: ${(e as Error).message}`, true); }
    render();
  });
  $('syncNow').addEventListener('click', async () => {
    try { const r = await d.sync.now(true); d.flash(r.note); } catch (e) { d.flash((e as Error).message, true); }
    render();
  });
  $('syncStop').addEventListener('click', async () => {
    if (!confirm('Turn sync off on this device? Your log and settings stay here as they are, and the copy in Google Drive stays for your other devices.')) return;
    S().on = false; S().email = ''; d.save();
    await googleSignOut();
    render();
  });
  $('syncRecover').addEventListener('click', async () => {
    const b = $('syncRecover') as HTMLButtonElement;
    b.disabled = true; $('syncNote').textContent = 'Looking through the copies in Google Drive…';
    try {
      const r = await d.sync.recoverImported();
      const msg = r.added ? `Recovered ${r.added} imported QSO${r.added === 1 ? '' : 's'} (of ${r.found} found in Google Drive's earlier copies). They'll sync to your other devices too.`
        : r.found ? `All ${r.found} imported QSOs found in Google Drive's earlier copies are already here.` : 'No imported QSOs were found in Google Drive\'s earlier copies.';
      d.flash(msg); $('syncNote').textContent = msg;
    } catch (e) { d.flash(`Couldn't recover: ${(e as Error).message}`, true); }
    b.disabled = false;
  });
  $('syncDev').addEventListener('change', () => { S().device = ($('syncDev') as HTMLInputElement).value.trim(); d.save(); });
  $('syncSecrets').addEventListener('change', () => {
    S().secrets = ($('syncSecrets') as HTMLInputElement).checked; d.save(); render();
    if (S().secrets && !getPass()) $('syncPass').focus();
  });
  $('syncPass').addEventListener('change', () => { setPass(($('syncPass') as HTMLInputElement).value); if (S().on && S().secrets) void d.sync.now().catch(() => {}); });
  $('syncPassShow').addEventListener('click', () => { const i = $('syncPass') as HTMLInputElement; i.type = i.type === 'password' ? 'text' : 'password'; $('syncPassShow').textContent = i.type === 'password' ? 'Show' : 'Hide'; });
  $('cfgSecrets').addEventListener('change', render);

  // ---- settings file ----
  $('cfgExport').addEventListener('click', async () => {
    const all = d.settings();
    const withSecrets = ($('cfgSecrets') as HTMLInputElement).checked;
    if (withSecrets && !getPass()) { d.flash('Type a passphrase first: passwords and keys are locked with it', true); $('syncPass').focus(); return; }
    const shared = publicSettings(all);
    const device: Obj = {};
    for (const k of DEVICE_KEYS) if (k in all && k !== 'sync') device[k] = (publicSettings({ x: all[k] }) as Obj).x ?? all[k];
    const stores: Record<string, string> = {};
    for (const k of FILE_STORES) { const v = localStorage.getItem(k); if (v != null) stores[k] = v; }
    const file = {
      app: 'DitDahDeck', kind: 'settings', fileVersion: 1, appVersion: d.version, exported: new Date().toISOString(), platform,
      settings: shared, device, stores,
      ...(withSecrets ? { secrets: await seal(secretPaths(all), getPass()) } : {}),
    };
    const day = new Date().toISOString().slice(0, 10);
    await d.saveFiles([{ name: `DitDahDeck settings ${day}.json`, text: JSON.stringify(file, null, 1) }]);
  });
  $('cfgImport').addEventListener('click', () => ($('cfgFile') as HTMLInputElement).click());
  $('cfgFile').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    let file: { app?: string; kind?: string; platform?: string; exported?: string; settings?: Obj; device?: Obj; stores?: Record<string, string>; secrets?: Sealed };
    try { file = JSON.parse(await f.text()); } catch { d.flash('That file isn\'t a DitDahDeck settings file', true); return; }
    if (file.app !== 'DitDahDeck' || file.kind !== 'settings' || !file.settings) { d.flash('That file isn\'t a DitDahDeck settings file', true); return; }
    const when = file.exported ? new Date(file.exported).toLocaleString() : 'an unknown date';
    if (!confirm(`Use the settings from ${f.name} (saved ${when})?\n\nYour log isn't touched. DitDahDeck reloads its screen to use them (the radio reconnects).`)) return;
    const sameKind = file.platform === platform;
    const useDevice = !!file.device && Object.keys(file.device).length > 0 &&
      confirm(`Also use the radio and screen settings from the file (radio, port, audio, layout)?${sameKind ? '' : `\n\nThe file is from ${file.platform === 'electron' ? 'the desktop app' : file.platform === 'android' ? 'the Android app' : 'a browser'}, so these may not fit this device.`}`);
    const all = d.settings();
    for (const [k, v] of Object.entries(file.settings)) if (!DEVICE_KEYS.has(k)) all[k] = withLocalSecrets(v, all[k]);
    if (useDevice) for (const [k, v] of Object.entries(file.device!)) if (DEVICE_KEYS.has(k) && k !== 'sync') all[k] = withLocalSecrets(v, all[k]);
    let note = '';
    if (file.secrets) {
      let pass = getPass();
      for (let tries = 0; tries < 2; tries++) {
        if (!pass) pass = prompt('This file has passwords and API keys locked with a passphrase. Type it to use them (or Cancel to skip them):') ?? '';
        if (!pass) { note = ' Passwords and keys were skipped.'; break; }
        try {
          const sec = await unseal<Record<string, string>>(file.secrets, pass);
          for (const [p, v] of Object.entries(sec)) setPath(all, p, v);
          if (!getPass()) setPass(pass);
          break;
        } catch { pass = ''; note = ' The passphrase didn\'t match, so passwords and keys were skipped.'; }
      }
    }
    for (const [k, v] of Object.entries(file.stores ?? {})) if (FILE_STORES.includes(k)) { try { localStorage.setItem(k, v); } catch { /* full */ } }
    d.save();
    d.flash(`Settings imported.${note} Reloading…`);
    await d.beforeRestart();
    setTimeout(() => location.reload(), 1200);
  });

  return { render };
}
