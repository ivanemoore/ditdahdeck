// "What's new" after an update (whatsnew.ts): the changelog sections between two versions.
import { readFileSync } from 'node:fs';
import { changesSince, headlines, itemHtml, parseChangelog } from '../src/whatsnew';

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fail++; };
const md = `# Changelog\n\nIntro.\n\n## Next version\n- **New thing:** it\n  goes on here.\n- Plain <one>\n\n## 1.0.0-beta.3\n- B3 a\n\n## 1.0.0-beta.2\n- B2 a\n- B2 b\n\n## 0.52.0\n- old\n`;
const secs = parseChangelog(md);
ok(secs.length === 4 && secs[0].items[0] === '**New thing:** it goes on here.', 'sections, with wrapped items joined');
const a = changesSince(md, '1.0.0-beta.2', '1.0.0-beta.4');
ok(a.map((s) => s.version).join() === '1.0.0-beta.4,1.0.0-beta.3', 'from beta.2 to beta.4: Next version counts as beta.4, and beta.3');
const b = changesSince(md, '1.0.0-beta.3', '1.0.0-beta.3');
ok(b.length === 0, 'nothing new when the version is the same');
const c = changesSince(md.replace('## Next version', '## 1.0.0-beta.4'), '0.52.0', '1.0.0-beta.4');
ok(c.length === 3, 'a released changelog: every version since');
ok(itemHtml('**New** `x` <b>') === '<b>New</b> <code>x</code> &lt;b&gt;', 'item HTML escaped, bold and code kept');
ok(changesSince(md, '', '1.0.0-beta.4').map((s) => s.version).join() === '1.0.0-beta.4', 'no earlier version known: only this version');
const real = changesSince(readFileSync('CHANGELOG.md', 'utf8'), '1.0.0-beta.3', '1.0.0-beta.4');
ok(real.length === 1 && real[0].items.length > 5, `the real changelog's Next version reads as beta.4 (${real[0]?.items.length} items)`);
{
  const md2 = '# Changelog\n\n## Unreleased\n- **Fixed: a bug.** It works.\n- **Frequency memories.** Tap.\n- **CW contest mode.** F-keys.\n- Plain item: more words\n\n## 1.0.0\n- **Old thing.**\n';
  const s2 = changesSince(md2, '1.0.0', '1.0.1');
  ok(s2.length === 1, 'Unreleased counts as the new version');
  ok(headlines(s2, 3).join('|') === 'Frequency memories|CW contest mode|Plain item', `the notice's short list: new things first, headlines only (${headlines(s2, 3).join('|')})`);
  ok(headlines(s2, 4)[3] === 'a bug', 'fixes after, without "Fixed:"');
  {
    const s3 = changesSince('## 1.1.0\nSince 1.0.0:\n- Fixes from a review: ARLHS look-ups.\n- **Lighthouses and castles:** WLOTA and WCA.\n- **Trips:** travel days.\n', '1.0.0', '1.1.0');
    const h = headlines(s3, 3).join('|');
    ok(h === 'Lighthouses and castles|Trips|Fixes from a review', `a "Fixes from a review" line goes after the new things, and a heading's colon is left off (${h})`);
  }
}
console.log(fail ? `\n${fail} failed` : "\nAll what's new tests passed");
process.exit(fail ? 1 : 0);
