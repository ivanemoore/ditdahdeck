// Every "Settings → Page → Section" in the guide, the docs, the website and the app's own messages points at a page
// and section that exist, with the section on that page. Found in review (Dec 2026): "Settings → Radio → Waterfall
// strip" (it's on Display), "Settings → Events" and "Settings → Spot list" (both under Spots & alerts), and
// "Tuning and power per mode" (shown as Automation). See docs/QA-TESTS.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SECTION_PLACES, SETTINGS_PAGES } from '../src/ui/settingsnav';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');

// ---- What the Settings window has: pages, sections (on which page) and field labels ----
const markup = read('src/ui/markup.ts');
const start = markup.indexOf('<dialog id="dlgSettings">');
const dlg = markup.slice(start, markup.indexOf('</dialog>', start));
const clean = (t: string) => t.replace(/<[^>]*>/g, '').replace(/\$\{[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Each section has an entry in SECTION_PLACES (tests/settingsplaces.ts checks that): its name is the shown title,
// or the start of the heading it matches.
const sections = new Map<string, string>(); // shown title (lower case) → page id
for (const p of SECTION_PLACES) {
  // Its heading as written (FT8) and as shown (FT8 and FT4), except where the shown name replaces it (Automation).
  const raw = p.match.source.replace(/^\^|\$$/g, '').replace(/\\(.)/g, '$1');
  if (!p.title || p.title.toLowerCase().startsWith(raw.toLowerCase())) sections.set(raw.toLowerCase(), p.page);
  if (p.title) sections.set(p.title.toLowerCase(), p.page);
}
// Field labels anywhere in the app's screens: the label's own words, before any menu or box inside it.
const fields = new Set<string>();
for (const f of readdirSync(join(root, 'src/ui'))) {
  const src = read(`src/ui/${f}`);
  for (const m of src.matchAll(/<(label|summary|b|button)[^>]*>([^<]*?)(?:<|$)/g)) {
    const t = m[2].replace(/\$\{[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().replace(/[:…]+$/, '').toLowerCase();
    if (t.length > 2) { fields.add(t); fields.add(t.replace(/\s*\([^)]*\)$/, '')); } // "Ask above (W)" is also "Ask above"
  }
  for (const m of src.matchAll(/<input type="checkbox"[^>]*\/?>\s*([^<]+)/g)) fields.add(m[1].trim().toLowerCase());
}
const pages = SETTINGS_PAGES.map((p) => ({ id: p.id, label: p.label.toLowerCase() }));
ok(sections.size > 30 && fields.size > 50, `read the Settings window (${sections.size} sections, ${fields.size} fields)`);

// ---- Where "Settings → …" is written ----
const files: string[] = ['README.md', 'docs/HOWTO.md', 'docs/PLAY-STORE.md', 'docs/FUTURE.md', 'docs/RELEASE-NOTES.md', 'CHANGELOG.md'];
const walk = (dir: string) => { for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.(ts|html)$/.test(f)) files.push(p); } };
walk('src'); walk('website/pages');
// Other apps' and systems' settings (WSJT-X, JS8Call, macOS, Android, Windows, Google…): not ours.
const OTHER = /WSJT|JS8Call|fldigi|macOS|System Settings|Android|Windows|iPhone|Google|Chrome|Privacy &|Manage apps|PoLo|Ham2K|Logger32|N1MM|Log4OM|MacLoggerDX|RUMlog|Location Services/i;
// Old names kept on purpose in the changelog (it records what things were called then).
const HISTORY = /^CHANGELOG\.md$/;

/** Moved out of Settings: [name, where it is now]. "What I'm activating" moved to the Activate page (Dec 2026). */
const NOT_IN_SETTINGS: [string, string][] = [["what i'm activating", 'on the Activate page']];
let checked = 0;
for (const f of files) {
  const text = read(f);
  const lines = text.split('\n');
  lines.forEach((line, n) => {
    for (const m of line.matchAll(/Settings → ([^→\n]+?)(?: → ([^→\n]+))?(?=$|[).,;:"'`<*\]]| (?:to|and|if|for|is|has|shows|sets|lists|goes|must|can|says|first|too|before|on|or|so|until|then|where|when|with|in)\b)/g)) {
      const context = lines.slice(Math.max(0, n - 1), n + 2).join(' ');
      // The 80 characters before it, and the match itself ("System Settings → Sound" on a Mac: "System " came just before).
      const at = line.indexOf(m[0], m.index ?? 0);
      if (OTHER.test(m[0]) || OTHER.test(line.slice(Math.max(0, at - 80), at + 'Settings'.length)) || OTHER.test(context.slice(Math.max(0, context.indexOf(m[0]) - 80), context.indexOf(m[0])))) continue;
      if (HISTORY.test(f) && !/^(Next version|Unreleased)\b/.test(text.slice(0, text.indexOf(line)).split('\n## ').slice(-1)[0] ?? '')) continue;
      const a = clean(m[1]).replace(/\*+/g, '').toLowerCase();
      const page = pages.find((p) => a.startsWith(p.label) || p.label.startsWith(a.split(' ')[0] + ' ') && a.split(' ')[0].length > 3 || p.label === a.split(' ')[0]);
      const where = `${f}:${n + 1} "${m[0].trim()}"`;
      checked++;
      if (!page) {
        // "Settings → Spot list": a section named without its page.
        const sec = [...sections.keys()].filter((s) => a.startsWith(s)).sort((x, y) => y.length - x.length)[0];
        const pg = sec ? SETTINGS_PAGES.find((p) => p.id === sections.get(sec))?.label : '';
        ok(false, `${where}: "${m[1].trim()}" is not a Settings page${sec ? ` (it's a section: write Settings → ${pg} → ${m[1].trim()})` : ''}`);
        continue;
      }
      if (!m[2]) continue;
      const b = clean(m[2]).replace(/[*"“”]+/g, '').toLowerCase();
      // The longest known section or field the text starts with.
      const sec = [...sections.keys()].filter((s) => b.startsWith(s)).sort((x, y) => y.length - x.length)[0];
      if (sec) { const on = sections.get(sec)!; if (on !== page.id) ok(false, `${where}: "${sec}" is on the ${SETTINGS_PAGES.find((p) => p.id === on)?.label} page, not ${SETTINGS_PAGES.find((p) => p.id === page.id)?.label}`); continue; }
      // Sections that moved out of Settings (their names still appear elsewhere in the app, so the field check passes them).
      const moved = NOT_IN_SETTINGS.find(([n]) => b.startsWith(n));
      if (moved) { ok(false, `${where}: "${m[2].trim()}" isn't in Settings any more: it's ${moved[1]}`); continue; }
      const fld = [...fields].some((x) => x.length > 2 && b.startsWith(x));
      if (!fld) ok(false, `${where}: no section or setting called "${m[2].trim()}" in Settings`);
    }
  });
}
ok(checked > 80, `checked ${checked} Settings paths`);
console.log(failed ? `\n${failed} FAILED` : '\nAll Settings paths point somewhere real');
process.exit(failed ? 1 : 0);
