// Log backups: settings section, "Back up now", and the automatic daily backup.
// Mac app: files in a folder (Documents/DitDahDeck Backups unless you pick another), oldest pruned.
// Phone and browser: there's no folder to write to quietly, so "Back up now" opens the share sheet / downloads,
// and a reminder appears when the last backup is a week old.
import { agoText, backupDue, backupFiles, backupNudge, defaultBackup, logHash, type BackupSettings } from '../backup';
import type { Qso } from '../log/qso';
import { platform } from '../platform';
import { appBackupLatest, appBackupWrite, isAndroid } from '../android';

export interface BackupDeps {
  backup: () => BackupSettings;
  save: () => void;
  qsos: () => Qso[];
  history: () => Qso[];
  flash: (msg: string, bad?: boolean) => void;
  /** Share sheet / download fallback. */
  saveFiles: (files: { name: string; text: string }[]) => Promise<void>;
  /** Where the settings section goes. */
  settingsPane: HTMLElement;
  /** Where the "Back up now" menu item goes (the Logbook ⋯ menu). */
  menuAfter: HTMLElement;
  /** Sync between devices: a recent sync counts as safe too. */
  sync?: () => { on: boolean; lastAt: number };
  /** Put a backup's files back (main log + imported QSOs), used to offer a restore on a new or reset phone. */
  restore?: (files: { name: string; text: string }[]) => Promise<void>;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const native = () => (platform === 'electron' ? window.ditdahdeckNative : undefined);

export function initBackup(d: BackupDeps) {
  const B = () => Object.assign(d.backup(), { ...defaultBackup(), ...d.backup() });
  const canFolder = !!native()?.backupWrite;
  // Android: backups go to the app's own storage, which Android's Google backup copies (and restores on a new phone).
  const canApp = !canFolder && isAndroid();
  const auto = canFolder || canApp;
  let defaultDir = '';

  const sec = document.createElement('div');
  sec.innerHTML = `
    <h3>Log backups</h3>
    <div class="row">
      <label><span><input type="checkbox" id="bkAuto" /> ${auto ? 'Back up the log automatically' : 'Remind me to back up the log'}</span></label>
      <label style="width:150px">Keep <select id="bkKeep">${[7, 14, 30, 60, 120].map((n) => `<option value="${n}">${n} backups</option>`).join('')}</select></label>
    </div>
    <div class="row" ${canFolder ? '' : 'hidden'}>
      <span class="grow mono ell" id="bkFolder"></span>
      <button type="button" class="sm" id="bkChoose">Choose folder…</button>
      <button type="button" class="sm" id="bkOpen">Open folder</button>
    </div>
    <div class="row" ${canFolder ? '' : 'hidden'}>
      <span class="grow ell" id="bkCloud"></span>
      <button type="button" class="sm" id="bkCloudIcloud" title="Pick a folder in iCloud Drive for the second copy">iCloud Drive…</button>
      <button type="button" class="sm" id="bkCloudChoose" title="Pick any folder: Google Drive, Dropbox, OneDrive or a USB stick">Other folder…</button>
      <button type="button" class="sm" id="bkCloudOff">Off</button>
    </div>
    <div class="row"><label><span><input type="checkbox" id="bkRemind" /> Remind me when the log goes two weeks without a backup or a sync</span></label></div>
    <div class="row"><button type="button" class="sm" id="bkNow">Back up now</button><button type="button" class="sm" id="bkShare" ${canApp ? '' : 'hidden'}>Save a copy to Drive…</button><span class="hint" id="bkStatus"></span></div>
    <p class="hint">${canApp
      ? 'Once a day (when the log has changed) and when you press QRT, DitDahDeck keeps ADIF copies of your log on this phone. Android\'s Google backup (Settings → Google → Backup, on by default) copies them to your Google account, and on a new or reset phone DitDahDeck offers to put the log back. "Save a copy to Drive…" sends the ADIF files through the share sheet: choose Drive, email or Files. You can also restore any time with Logbook ⋯ → Import ADIF.'
      : canFolder
      ? 'Once a day (when the log has changed) and when you press QRT, DitDahDeck saves your log as ADIF files in this folder: one for your DitDahDeck log, one for imported QSOs. A second copy can go to iCloud Drive or another synced folder (Google Drive, Dropbox), so the log is safe off this computer too. Restore with Logbook ⋯ → Import ADIF.'
      : 'On this device DitDahDeck can\'t write to a folder by itself. "Back up now" saves ADIF files through the share sheet (choose Drive, email or Files); with the reminder on, you\'re reminded when the last backup is a week old. Restore with Logbook ⋯ → Import ADIF.'}</p>`;
  d.settingsPane.append(...sec.children);

  const q = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const status = () => {
    const b = B();
    q('bkStatus').textContent = `Last backup: ${agoText(b.last)}${b.last ? ` (${new Date(b.last).toLocaleString()})` : ''}`;
    q('bkFolder').textContent = b.folder || defaultDir || 'Documents/DitDahDeck Backups';
    q<HTMLInputElement>('bkAuto').checked = b.auto;
    q<HTMLSelectElement>('bkKeep').value = String(b.keep);
    q<HTMLInputElement>('bkRemind').checked = b.remind !== false;
    q('bkCloud').innerHTML = b.cloudFolder ? `Second copy: <span class="mono">${esc(b.cloudFolder)}</span>` : '<span class="hint">Second copy (cloud): off</span>';
    q('bkCloudOff').hidden = !b.cloudFolder;
  };
  if (canFolder) void native()!.backupDefaultDir!().then((x) => { defaultDir = x; status(); });
  else if (!canApp && !d.backup().last && d.backup().auto) { d.backup().auto = false; d.save(); } // a reminder is opt-in in a browser
  status();

  q('bkAuto').addEventListener('change', () => { B().auto = q<HTMLInputElement>('bkAuto').checked; d.save(); void maybe(); });
  q('bkRemind').addEventListener('change', () => { B().remind = q<HTMLInputElement>('bkRemind').checked; d.save(); });
  q('bkKeep').addEventListener('change', () => { B().keep = Number(q<HTMLSelectElement>('bkKeep').value); d.save(); });
  q('bkChoose').addEventListener('click', async () => {
    const dir = await native()?.backupChooseDir?.(B().folder || defaultDir);
    if (dir) { B().folder = dir; d.save(); status(); }
  });
  const icloudDir = () => (defaultDir ? defaultDir.replace(/\/Documents\/DitDahDeck Backups$/, '/Library/Mobile Documents/com~apple~CloudDocs') : '');
  const pickCloud = async (start: string) => {
    const dir = await native()?.backupChooseDir?.(start);
    if (!dir) return;
    if (dir === (B().folder || defaultDir)) { d.flash('Pick a different folder from the main backup folder', true); return; }
    B().cloudFolder = dir; d.save(); status();
    void run(true);
  };
  q('bkCloudIcloud').addEventListener('click', () => void pickCloud(B().cloudFolder || icloudDir()));
  q('bkCloudChoose').addEventListener('click', () => void pickCloud(B().cloudFolder || defaultDir));
  q('bkCloudOff').addEventListener('click', () => { B().cloudFolder = ''; d.save(); status(); });
  q('bkOpen').addEventListener('click', () => void native()?.openFolder?.(B().folder || defaultDir));
  q('bkNow').addEventListener('click', () => void run(true));
  q('bkShare').addEventListener('click', async () => {
    const qs = d.qsos(), hist = d.history();
    if (!qs.length && !hist.length) { d.flash('The log is empty: nothing to save'); return; }
    await d.saveFiles(backupFiles(qs, hist));
  });

  // Logbook ⋯ menu entry.
  const mi = document.createElement('button');
  mi.type = 'button'; mi.id = 'btnBackupNow'; mi.textContent = 'Back up the log now';
  d.menuAfter.after(mi);
  mi.addEventListener('click', () => void run(true));

  let busy = false;
  /** Make a backup now. `manual` = the user asked (always runs, and says so). */
  async function run(manual: boolean): Promise<boolean> {
    if (busy) return false;
    const qs = d.qsos(), hist = d.history();
    if (!qs.length && !hist.length) { if (manual) d.flash('The log is empty: nothing to back up'); return false; }
    busy = true;
    try {
      const files = backupFiles(qs, hist);
      if (canFolder) {
        const r = await native()!.backupWrite!(B().folder || defaultDir, files, B().keep);
        let cloud = '';
        const cf = B().cloudFolder;
        if (cf) {
          try { await native()!.backupWrite!(cf, files, B().keep); cloud = ' and the second copy'; }
          catch (e) { d.flash(`The second (cloud) copy failed: ${(e as Error).message}`, true); }
        }
        if (manual) d.flash(`Backed up ${qs.length} QSOs to ${r.dir}${cloud}`);
      } else if (canApp) {
        await appBackupWrite(files, B().keep);
        if (manual) d.flash(`Backed up ${qs.length} QSOs on this phone (Android's Google backup copies them)`);
      } else if (manual) {
        await d.saveFiles(files);
      } else return false;
      const b = B(); b.last = new Date().toISOString(); b.lastHash = logHash(qs, hist); d.save();
      status();
      return true;
    } catch (e) {
      d.flash(`Log backup failed: ${(e as Error).message}`, true);
      return false;
    } finally { busy = false; }
  }

  let reminded = false;
  /** The automatic part: called at start-up, every hour and after QRT. */
  async function maybe(force = false) {
    const b = B();
    const hash = logHash(d.qsos(), d.history());
    if (auto && backupDue(b, hash, Date.now(), force)) await run(false);
    // Two weeks with nothing safe anywhere else (automatic backups off or failing, no sync): say so, with a button.
    const days = reminded ? null : backupNudge(B(), logHash(d.qsos(), d.history()), d.qsos().length, d.sync?.() ?? { on: false, lastAt: 0 });
    // (Not in automated tests, where a bar would cover what they click, unless a test asks for it.)
    if (days === null || document.querySelector('.backupbar') || (navigator.webdriver && !localStorage.getItem('ditdahdeck.test.nudges'))) return;
    reminded = true;
    const bar = document.createElement('div');
    bar.className = 'updbar backupbar';
    bar.innerHTML = `<span>Your log (${d.qsos().length} QSOs) ${Number.isFinite(days) ? `hasn't been backed up or synced for ${Math.floor(days)} days` : "hasn't been backed up or synced yet"}. A copy somewhere else keeps it safe if this ${isAndroid() ? 'phone' : 'computer'} is lost or breaks.</span>
      <button type="button" class="sm primary" data-b="now">Back up now</button><button type="button" class="sm" data-b="later">In a week</button><button type="button" class="sm" data-b="off" title="Settings → Sync & backup can turn it back on">Don't remind me</button>`;
    bar.addEventListener('click', async (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (!k) return;
      bar.remove();
      if (k === 'now') await run(true);
      if (k === 'later') { B().snooze = new Date(Date.now() + 7 * 86_400_000).toISOString(); d.save(); }
      if (k === 'off') { B().remind = false; d.save(); status(); }
    });
    document.body.append(bar);
  }
  // A new or reset phone: the log is empty but Google backup brought the phone's log backups back.
  if (canApp && d.restore) {
    setTimeout(async () => {
      if (d.qsos().length || d.history().length) return;
      const bk = await appBackupLatest();
      if (!bk) return;
      const when = bk.stamp.replace('_', ' ').replace(/(\d\d)(\d\d)$/, '$1:$2');
      if (!confirm(`Your log is empty, but this phone has a backup of it from ${when}.\n\nPut the log back from that backup?`)) return;
      await d.restore!(bk.files);
    }, 4000);
  }
  if (new URLSearchParams(location.search).has('demo')) (window as unknown as { __backupMaybe?: unknown }).__backupMaybe = () => maybe();
  setTimeout(() => void maybe(), 20_000);
  setInterval(() => void maybe(), 3600_000);

  return {
    /** After QRT: back up straight away if the log changed. */
    afterActivation: () => void maybe(true),
    runNow: () => run(true),
    refresh: status,
  };
}
