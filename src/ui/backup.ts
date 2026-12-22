// Log backups: settings section, "Back up now", and the automatic daily backup.
// Mac app: files in a folder (Documents/DitDahDeck Backups unless you pick another), oldest pruned.
// Phone and browser: there's no folder to write to quietly, so "Back up now" opens the share sheet / downloads,
// and a reminder appears when the last backup is a week old.
import { agoText, backupDue, backupFiles, defaultBackup, logHash, type BackupSettings } from '../backup';
import type { Qso } from '../log/qso';
import { platform } from '../platform';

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
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const native = () => (platform === 'electron' ? window.rigdeckNative : undefined);

export function initBackup(d: BackupDeps) {
  const B = () => Object.assign(d.backup(), { ...defaultBackup(), ...d.backup() });
  const canFolder = !!native()?.backupWrite;
  let defaultDir = '';

  const sec = document.createElement('div');
  sec.innerHTML = `
    <h3>Log backups</h3>
    <div class="row">
      <label><span><input type="checkbox" id="bkAuto" /> ${canFolder ? 'Back up the log automatically' : 'Remind me to back up the log'}</span></label>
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
    <div class="row"><button type="button" class="sm" id="bkNow">Back up now</button><span class="hint" id="bkStatus"></span></div>
    <p class="hint">${canFolder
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
    q('bkCloud').innerHTML = b.cloudFolder ? `Second copy: <span class="mono">${esc(b.cloudFolder)}</span>` : '<span class="hint">Second copy (cloud): off</span>';
    q('bkCloudOff').hidden = !b.cloudFolder;
  };
  if (canFolder) void native()!.backupDefaultDir!().then((x) => { defaultDir = x; status(); });
  else if (!d.backup().last && d.backup().auto) { d.backup().auto = false; d.save(); } // a reminder is opt-in off the Mac
  status();

  q('bkAuto').addEventListener('change', () => { B().auto = q<HTMLInputElement>('bkAuto').checked; d.save(); void maybe(); });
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
    if (canFolder) { if (backupDue(b, hash, Date.now(), force)) await run(false); return; }
    // Elsewhere: a gentle reminder, once per session, when the log changed and the last backup is a week old.
    if (!b.auto || reminded || hash === b.lastHash || !d.qsos().length) return;
    if (b.last && Date.now() - Date.parse(b.last) < 7 * 24 * 3600_000) return;
    reminded = true;
    d.flash(`Your log hasn't been backed up ${b.last ? `since ${agoText(b.last)}` : 'yet'}: Logbook ⋯ → Back up the log now`);
  }
  setTimeout(() => void maybe(), 20_000);
  setInterval(() => void maybe(), 3600_000);

  return {
    /** After QRT: back up straight away if the log changed. */
    afterActivation: () => void maybe(true),
    runNow: () => run(true),
    refresh: status,
  };
}
