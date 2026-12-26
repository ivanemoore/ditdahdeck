// Asked-once windows at start-up: the Windows/Linux "untested" notice, and anonymous usage reports (src/usage.ts):
// asked once, then one report a day. Moved out of main.ts.
import { desktopOsName } from '../desktop';
import { httpPostJson } from '../platform';
import type { Qso } from '../log/qso';
import type { Settings } from '../settings';
import { defaultUsage, hookUsage, newId as newInstallId, report as usageReport, sendIfDue, statsAvailable } from '../usage';

export interface StartupNoticeDeps {
  settings: () => Settings;
  save: () => void;
  qsos: () => Qso[];
  platform: string;
  version: string;
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const inp = (sel: string) => document.querySelector(sel) as HTMLInputElement;

export function initStartupNotices(d: StartupNoticeDeps) {
  const platform = d.platform;
  const appVersion = d.version;
  // ---------- Windows and Linux: new and untested, so say so once per version ----------
  // Windows has been used on the air (FT-710, Dec 2026); Linux hasn't been tried with radio audio yet.
  if (platform === 'electron' && desktopOsName() === 'Linux') {
    const key = `ditdahdeck.untestedSeen.${appVersion}`;
    let seen = false; try { seen = !!localStorage.getItem(key); } catch { /* ignore */ }
    if (!seen) setTimeout(() => {
      const dlg = document.createElement('dialog');
      dlg.className = 'deskdlg';
      dlg.innerHTML = `<form method="dialog"><h3>⚠ ${desktopOsName()} version: early</h3>
        <p>DitDahDeck for ${desktopOsName()} is brand new. CAT control has been tried with a radio, but radio audio (FT8, the waterfall) hasn't been confirmed yet, so expect problems.</p>
        <p>Keep a copy of your log (Logbook ⋯ → Export ADIF), and please tell us what works and what doesn't: Help → Report a Problem, or ivan@k7sty.com.</p>
        <div class="row"><span class="grow"></span><button value="ok" class="primary">OK, I understand</button></div></form>`;
      document.body.append(dlg);
      dlg.addEventListener('close', () => { try { localStorage.setItem(key, '1'); } catch { /* ignore */ } dlg.remove(); }, { once: true });
      dlg.showModal();
    }, 2500);
  }

  hookUsage();
  function setUsage(on: boolean) {
    const settings = d.settings();
    settings.stats = { ...(settings.stats ?? defaultUsage()), asked: true, on };
    if (on && !settings.stats.id) settings.stats.id = newInstallId();
    d.save();
    if (on) void sendUsage();
  }
  const sendUsage = () => navigator.webdriver ? Promise.resolve(false) : sendIfDue(d.settings(), d.qsos(), platform, appVersion, (url, body) => httpPostJson(url, body), () => d.save());
  function askUsage() {
    // Not in automated browsers (tests): they'd get a window in the way, and must never send reports.
    const settings = d.settings();
    if (!statsAvailable() || settings.stats?.asked || !settings.setupDone || navigator.webdriver) return;
    if (document.querySelector('dialog[open]')) { setTimeout(askUsage, 60_000); return; }
    const dlg = $('#dlgUsage') as HTMLDialogElement;
    dlg.addEventListener('close', () => setUsage(dlg.returnValue === 'yes'), { once: true });
    dlg.showModal();
  }
  setTimeout(askUsage, 20_000);
  setTimeout(() => void sendUsage(), 60_000);
  setInterval(() => void sendUsage(), 6 * 3600_000);
  $('#usOn').addEventListener('change', () => setUsage(inp('#usOn').checked));
  $('#btnUsShow').addEventListener('click', () => {
    const pre = $('#usReport') as HTMLElement;
    const r = usageReport(d.settings(), d.qsos(), platform, appVersion);
    pre.textContent = `${statsAvailable() ? '' : '(Reporting isn\'t switched on in this build yet, so nothing is sent.)\n'}${JSON.stringify({ ...r, id: r.id ? `${r.id.slice(0, 8)}… (random, made on this device)` : '(made when you turn this on)' }, null, 2)}`;
    pre.hidden = false;
  });
}
