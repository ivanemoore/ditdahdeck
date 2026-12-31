// "A newer version is out": a bar with Get it / Later / Skip, and the Check for Updates menu item.
import { installSource, isAndroid, openPlay, openUrl } from '../android';
import { changesUrl, checkForUpdate, compareVersions, latestVersion, PLAY_APP_URL, PLAY_WEB_URL, RELEASES_URL, updateFrom } from '../update';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface UpdateDeps { enabled: () => boolean; version: string; flash: (msg: string, warn?: boolean) => void }

/** Quietly (manual false: only if turned on, and not for a skipped version) or on request (says what it found). */
export async function checkUpdates(manual: boolean, d: UpdateDeps) {
  if (!manual && !d.enabled()) return;
  let dismissed = '';
  try { dismissed = manual ? '' : localStorage.getItem('dd.updDismissed') ?? ''; } catch { /* storage off */ }
  if (manual) {
    const latest = await latestVersion();
    if (latest === 'error') { d.flash("Couldn't check for a newer version (the update page isn't reachable). Releases are listed on GitHub.", true); return; }
    if (!latest || compareVersions(latest.version, d.version) <= 0) { d.flash(`DitDahDeck ${d.version} is the newest version`); return; }
  }
  const v = await checkForUpdate(d.version, dismissed);
  if (!v || document.getElementById('updBar')) return;
  const from = updateFrom(isAndroid(), await installSource());
  if (document.getElementById('updBar')) return;
  const bar = document.createElement('div');
  bar.id = 'updBar'; bar.className = 'updbar';
  bar.innerHTML = `<span>DitDahDeck ${esc(v.version)} is out (you have ${esc(d.version)}).</span><button type="button" class="sm primary" data-u="get">${from === 'play' ? 'Update in Play Store' : 'Get it'}</button><button type="button" class="sm" data-u="new">What's new</button><button type="button" class="sm" data-u="later">Later</button><button type="button" class="sm" data-u="skip">Skip this version</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-u]')?.dataset.u;
    if (!k) return;
    if (k === 'get') void (from === 'play' ? openPlay(PLAY_APP_URL, PLAY_WEB_URL) : openUrl(v.url || RELEASES_URL));
    if (k === 'new') { void openUrl(changesUrl(v.version)); return; }
    if (k === 'skip') { try { localStorage.setItem('dd.updDismissed', v.version); } catch { /* storage off */ } }
    bar.remove();
  });
  document.body.append(bar);
}

/** The version this device last ran ("" the first time). */
const LAST_KEY = 'ditdahdeck.lastVersion';
/** The version before the last update (for Help → What's new). */
const PREV_KEY = 'ditdahdeck.prevVersion';
/** Help → What's new: the changes since the version you updated from (or this version's, after a fresh install). */
export function openWhatsNew(version: string) {
  let prev = '';
  try { prev = localStorage.getItem(PREV_KEY) ?? ''; } catch { /* private mode */ }
  void import('./whatsnewdlg').then((m) => m.showWhatsNew(prev, version)).catch(() => void openUrl(changesUrl(version)));
}
/**
 * After an update: a bar saying what this version is, with a link to what's new. Shown once per version, and not on a
 * fresh install or when going back to an older version. Versions before beta.3 didn't note their version, so an
 * existing setup (`existing`: set up before this start) with nothing noted counts as an update too.
 */
export function noticeUpdated(version: string, existing: boolean): boolean {
  let last = '';
  try { last = localStorage.getItem(LAST_KEY) ?? ''; localStorage.setItem(LAST_KEY, version); } catch { return false; }
  if (!last && !existing) return false;
  if (last && compareVersions(version, last) <= 0) return false;
  document.getElementById('updBar')?.remove(); // just updated: an older "is out" bar no longer applies
  const bar = document.createElement('div');
  bar.id = 'updBar'; bar.className = 'updbar';
  bar.innerHTML = `<span>Updated to DitDahDeck ${esc(version)}${last ? ` (from ${esc(last)})` : ''}. Your settings, log and profiles carried over.<span class="wnshort"></span></span><button type="button" class="sm primary" data-u="new">What's new</button><button type="button" class="sm" data-u="ok">OK</button>`;
  try { localStorage.setItem(PREV_KEY, last); } catch { /* private mode */ }
  // The first few changes in the notice itself (the changelog loads only now).
  void import('./whatsnewdlg').then((m) => {
    const w = m.whatsNewShort(last, version);
    if (!w.lines.length) return;
    const el = bar.querySelector('.wnshort');
    if (el) el.innerHTML = ` New: ${w.lines.map(esc).join(' · ')}${w.total > w.lines.length ? ` and ${w.total - w.lines.length} more` : ''}.`;
  }).catch(() => undefined);
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-u]')?.dataset.u;
    if (!k) return;
    if (k === 'new') void import('./whatsnewdlg').then((m) => m.showWhatsNew(last, version)).catch(() => void openUrl(changesUrl(version)));
    bar.remove();
  });
  document.body.append(bar);
  return true;
}
