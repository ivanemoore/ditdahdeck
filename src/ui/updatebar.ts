// "A newer version is out": a bar with Get it / Later / Skip, and the Check for Updates menu item.
import { openUrl } from '../android';
import { checkForUpdate, compareVersions, latestVersion, RELEASES_URL } from '../update';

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
  const bar = document.createElement('div');
  bar.id = 'updBar'; bar.className = 'updbar';
  bar.innerHTML = `<span>DitDahDeck ${esc(v.version)} is out (you have ${esc(d.version)}).</span><button type="button" class="sm primary" data-u="get">Get it</button><button type="button" class="sm" data-u="later">Later</button><button type="button" class="sm" data-u="skip">Skip this version</button>`;
  bar.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-u]')?.dataset.u;
    if (!k) return;
    if (k === 'get') void openUrl(v.url || RELEASES_URL);
    if (k === 'skip') { try { localStorage.setItem('dd.updDismissed', v.version); } catch { /* storage off */ } }
    bar.remove();
  });
  document.body.append(bar);
}
