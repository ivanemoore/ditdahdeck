// "What's new" after an update: the changelog sections between the version you had and this one, shown in the app
// (it's bundled, so this works offline). "Next version" counts as this version in builds made before it's renamed.
import { compareVersions } from './update';

export interface ChangeSection { version: string; items: string[] }

/** The changelog's sections, newest first, each a list of items (an item's indented lines joined to it). */
export function parseChangelog(md: string): ChangeSection[] {
  const out: ChangeSection[] = [];
  let cur: ChangeSection | null = null;
  for (const line of md.split('\n')) {
    const h = /^## (.+)$/.exec(line);
    if (h) { cur = { version: h[1].trim(), items: [] }; out.push(cur); continue; }
    if (!cur) continue;
    if (/^- /.test(line)) cur.items.push(line.slice(2).trim());
    else if (/^\s{2,}\S/.test(line) && cur.items.length) cur.items[cur.items.length - 1] += ` ${line.trim()}`;
  }
  return out;
}

/** What changed after `from`, up to and including `to`. */
export function changesSince(md: string, from: string, to: string): ChangeSection[] {
  const secs = parseChangelog(md);
  const hasTo = secs.some((s) => s.version === to);
  return secs
    .map((s) => (s.version === 'Next version' && !hasTo ? { ...s, version: to } : s))
    // Without a known earlier version (set up before versions were noted): just this version's changes.
    .filter((s) => /^\d/.test(s.version) && compareVersions(s.version, to) <= 0 && (from ? compareVersions(s.version, from) > 0 : s.version === to) && s.items.length);
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** An item as HTML: escaped, with **bold** and `code` kept. */
export const itemHtml = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
