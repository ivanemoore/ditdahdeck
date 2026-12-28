// Builds the website (ditdahdeck.com) into site/. Runs at the end of `npm run build`; `npm run site` runs it alone.
//   website/pages/*.html   the pages: a <!-- title / description --> comment, then the page's content
//   website/style.css, website/site.js
//   docs/FAQ.md            becomes faq.html
//   docs/HOWTO.md          becomes guide.html, docs/privacy.md becomes privacy.html, CHANGELOG.md becomes
//                          changes.html (the app's "What's new" links), so they never fall behind
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const REPO = 'https://github.com/ivanemoore/ditdahdeck';
/** Google Analytics for the website only, never the app: the "G-" measurement ID, or '' for none. */
const ANALYTICS = 'G-THWHR3F6GB';
const SITE = 'https://www.ditdahdeck.com/';
const address = (name) => SITE + (name === 'index' ? '' : `${name}.html`);
const NAV = [['how-it-works', 'How it works'], ['download', 'Download'], ['guide', 'Guide'], ['faq', 'FAQ'], ['stats', 'Numbers'], ['support', 'Get help'], ['contribute', 'Contribute']];

/** The same heading ids GitHub makes, so links between sections work in both places. */
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function markdown(text) {
  const heads = [];
  const md = new Marked({
    renderer: {
      heading({ tokens, depth, text: raw }) {
        const id = slug(raw);
        heads.push({ id, depth, text: raw });
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      image({ href, text: alt }) { return `<img class="shot" loading="lazy" src="${href}" alt="${attr(alt)}">`; },
      table(t) {
        const cell = (c, tag) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = t.header.some((c) => c.text) ? `<thead><tr>${t.header.map((c) => cell(c, 'th')).join('')}</tr></thead>` : '';
        return `<div class="scroll"><table>${head}<tbody>${t.rows.map((r) => `<tr>${r.map((c) => cell(c, 'td')).join('')}</tr>`).join('')}</tbody></table></div>\n`;
      },
    },
  });
  return { html: md.parse(text), heads };
}

// Runs only on the real site (not previews), and not for browsers that send Global Privacy Control. Advertising is
// always off. Analytics cookies are off where the law wants permission first (EU/EEA, UK, Switzerland).
const NO_COOKIES = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' ');
const analytics = !ANALYTICS ? '' : `<script>
if (/(^|\\.)ditdahdeck\\.com$/.test(location.hostname) && !navigator.globalPrivacyControl) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  const off = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  gtag('consent', 'default', { ...off, analytics_storage: 'granted' });
  gtag('consent', 'default', { ...off, analytics_storage: 'denied', region: ${JSON.stringify(NO_COOKIES)} });
  gtag('js', new Date());
  gtag('config', '${ANALYTICS}', { allow_google_signals: false, allow_ad_personalization_signals: false });
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: 'https://www.googletagmanager.com/gtag/js?id=${ANALYTICS}' }));
}
</script>
`;

function page(name, title, description, body, wide = false) {
  const nav = NAV.map(([n, t]) => `<a href="${n}.html"${n === name ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  writeFileSync(`${root}site/${name}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attr(title)}</title>
<meta name="description" content="${attr(description)}">
<link rel="canonical" href="${address(name)}">
<meta property="og:url" content="${address(name)}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DitDahDeck">
<meta property="og:image" content="${SITE}share.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="DitDahDeck: your radio, spots and log on one screen. The app's main screen with the frequency and a list of spots.">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0f1419">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="style.css">
${analytics}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap">
<a class="name" href="./"><img src="icon.svg" alt="" width="40" height="40"><span><span class="a">Dit</span><span class="b">Dah</span><span class="c">Deck</span></span></a>
<nav aria-label="Main">${nav}</nav>
</div></header>
<main id="main" class="wrap${wide ? ' wide' : ''}">
${body.trim().replaceAll('{{REPO}}', REPO)}
</main>
<footer><div class="wrap">
<p>Copyright © 2026 Ivan Moore, K7STY. Free software under the <a href="${REPO}/blob/main/LICENSE">GNU GPL v3.0 or later</a>.</p>
<p><a href="${REPO}">Source code</a> <a href="changes.html">What's new</a> <a href="privacy.html">Privacy</a> <a href="mailto:ivan@k7sty.com">ivan@k7sty.com</a></p>
</div></footer>
<script src="site.js" defer></script>
</body>
</html>
`);
}

rmSync(`${root}site`, { recursive: true, force: true });
mkdirSync(`${root}site`, { recursive: true });
// share.png (1200 x 630) is the picture shown when someone shares a link to the site.
for (const f of ['style.css', 'site.js', 'share.png']) cpSync(`${root}website/${f}`, `${root}site/${f}`);
cpSync(`${root}public/icon.svg`, `${root}site/icon.svg`);
cpSync(`${root}docs/howto`, `${root}site/howto`, { recursive: true });

for (const f of readdirSync(`${root}website/pages`).filter((n) => n.endsWith('.html'))) {
  const src = read(`website/pages/${f}`);
  const m = /^<!--\s*title:\s*(.+?)\s*\n\s*description:\s*(.+?)\s*-->/.exec(src);
  if (!m) throw new Error(`website/pages/${f} must start with a title and description comment`);
  page(f.slice(0, -5), m[1], m[2], src.slice(m[0].length));
}

// The guide: its own contents list becomes the menu at the side.
const howto = read('docs/HOWTO.md')
  .replace(/\*\*Contents\*\*\n[\s\S]*?\n---\n/, '')
  .replace(/\]\((?:\.\.\/)+releases\/latest\)/g, '](download.html)')
  .replace(/\]\((?:docs\/)?([A-Z-]+\.md)\)/g, `](${REPO}/blob/main/docs/$1)`)
  .replace("project's GitHub issues page", 'project\'s [help page](support.html)');
const g = markdown(howto);
const toc = g.heads.filter((h) => h.depth === 2).map((h) => `<li><a href="#${h.id}">${h.text.replace(/^\d+\.\s*/, '')}</a></li>`).join('');
page('guide', 'DitDahDeck guide', 'How to set up and use DitDahDeck: radios, spots, activating, FT8, CW, the logbook and uploads.',
  `<div class="guide"><aside><details class="toc" open><summary>Contents</summary><ol>${toc}</ol></details></aside><article>${g.html}</article></div>`, true);

// The FAQ, with its sections in the menu at the side. Links to other files in the repository go to their page here, or
// to GitHub.
const faq = markdown(read('docs/FAQ.md')
  .replace(/\*\*On this page:\*\*[\s\S]*?\n\n/, '')
  .replaceAll(`](${SITE}`, '](').replaceAll(`](${SITE.slice(0, -1)})`, '](./)')
  .replace(/\]\(HOWTO\.md/g, '](guide.html').replace(/\]\(privacy\.md/g, '](privacy.html')
  .replace(/\]\(\.\.\//g, `](${REPO}/blob/main/`).replace(/\]\(([A-Z-]+\.md)/g, `](${REPO}/blob/main/docs/$1`)
  .replace("this repository's\n[releases]", "the project's\n[releases on GitHub]"));
const faqToc = faq.heads.filter((h) => h.depth === 2).map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`).join('');
page('faq', 'DitDahDeck FAQ', 'Common questions about DitDahDeck: which radios work, installing, FT8 and CW, backups, sync and privacy.',
  `<div class="guide"><aside><details class="toc" open><summary>Contents</summary><ul>${faqToc}</ul></details></aside><article>${faq.html}</article></div>`, true);

// What's new: the changelog, newest first, with each version's heading as an anchor (#next-version, #100-beta3 …).
page('changes', 'What\'s new in DitDahDeck', 'What changed in each version of DitDahDeck.', `<article>${markdown(read('CHANGELOG.md').replace(/^The full history is in the git log.*$/m, 'What changed for users in each version. The full history is in the git log.')).html}</article>`);

page('privacy', 'DitDahDeck privacy policy', 'What DitDahDeck keeps on your device and what it sends when you ask it to.', `<article>${markdown(read('docs/privacy.md').replace(/^([^\n-].*:)\n- /gm, '$1\n\n- ')).html}</article>`);

// Every link and picture inside the site must exist.
const files = Object.fromEntries(readdirSync(`${root}site`).filter((n) => n.endsWith('.html')).map((n) => [n, read(`site/${n}`)]));
const bad = [];
// (Windows lists sub-folders with backslashes.)
const siteFiles = new Set(readdirSync(`${root}site`, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')));
for (const [n, html] of Object.entries(files)) {
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(url)) continue;
    const [file, id] = url.split('#');
    const target = file === '' ? n : file === './' ? 'index.html' : file;
    if (target.endsWith('.html') ? !files[target] || (id && !files[target].includes(`id="${id}"`)) : !siteFiles.has(target)) bad.push(`${n}: ${url}`);
  }
}
// For search engines: the list of pages, and where to find it.
const urls = Object.keys(files).map((n) => `  <url><loc>${address(n.slice(0, -5))}</loc></url>`).join('\n');
writeFileSync(`${root}site/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
writeFileSync(`${root}site/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
if (bad.length) { console.error(`Broken links in the website:\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log(`Website: ${Object.keys(files).length} pages in site/`);
