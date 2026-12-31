// The "What's new" window (loaded only when asked for: it carries the changelog).
import changelog from '../../CHANGELOG.md?raw';
import { changesSince, headlines, itemHtml } from '../whatsnew';
import { changesUrl } from '../update';
import { openUrl } from '../android';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** For the update notice: the first few things that changed, and how many in all. */
export function whatsNewShort(from: string, version: string): { lines: string[]; total: number } {
  const secs = changesSince(changelog, from, version);
  return { lines: headlines(secs, 3), total: secs.reduce((n, s) => n + s.items.length, 0) };
}

/** The changes since `from` in a window (from the bundled changelog), with the full list on the website. */
export function showWhatsNew(from: string, version: string) {
  const secs = changesSince(changelog, from, version);
  if (!secs.length) { void openUrl(changesUrl(version)); return; }
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgWhatsNew';
  dlg.innerHTML = `<div class="sumhead"><h2>What's new${from ? ` since ${esc(from)}` : ''}</h2><span class="spacer"></span><button type="button" class="sm" data-w="close">Close</button></div>
    <div class="wnbody">${secs.map((s) => `<h3>${esc(s.version)}</h3><ul>${s.items.map((i) => `<li>${itemHtml(i)}</li>`).join('')}</ul>`).join('')}</div>
    <div class="row"><span class="spacer"></span><button type="button" class="sm" data-w="web">Full changelog</button><button type="button" class="sm primary" data-w="close">OK</button></div>`;
  dlg.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-w]')?.dataset.w;
    if (k === 'web') void openUrl(changesUrl(version));
    if (k) { dlg.close(); dlg.remove(); }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
