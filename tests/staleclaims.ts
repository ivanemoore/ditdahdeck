// Claims that were true once and aren't any more must not come back in the guide, docs, website or app.
// When a review finds an outdated statement, add a pattern here (with when and why). See docs/QA-TESTS.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const root = new URL('..', import.meta.url).pathname;

const STALE: { re: RegExp; why: string }[] = [
  // Dec 2026: Linux used on the air (G90: CAT, FT8 receive and transmit). The download page still said otherwise.
  { re: /radio audio (?:not yet|hasn't been) confirmed/i, why: 'Linux radio audio has been confirmed (Dec 2026)' },
  { re: /Linux is early/i, why: 'Linux has been used on the air (Dec 2026)' },
  // Dec 2026: the download page still marked Windows and Linux "untested" (a label added by website/site.js) and "new".
  { re: /untested ·|Windows and Linux are new/i, why: 'Windows and Linux have both been used on the air (Dec 2026)' },
  // Dec 2026: the README's "not yet confirmed" list still named things that had since been used on the air.
  { re: /\*\*Windows\*\* hasn't been run yet|started and checked\s*$/i, why: 'Windows and Linux have both been used on the air (Dec 2026)' },
  { re: /^- JS8 on the air|^- PSK, RTTY, Olivia/, why: 'JS8, RTTY, PSK31 and Feld Hell have been used on the air (Dec 2026)' },
  // Dec 2026: the Settings window has pages; these old places moved.
  { re: /Settings → Spotting\b/, why: 'spotting keys are under Settings → Accounts → Spotting services' },
  { re: /Settings → Display → Mac app/, why: 'the section is Settings → Display → Desktop app' },
  // Dec 2026: the FCC database can be built on Android too; the Offline callsigns hint still said desktop only.
  { re: /built in the desktop app|FCC[^.]*desktop only/i, why: 'the FCC database is built on Android as well as the desktop (Dec 2026)' },
  // Dec 2026: the repository is public; update.ts still said it was private.
  { re: /repository is private|private for now|private repo/i, why: 'the repository is public (GPL-3.0)' },
];

const files: string[] = ['README.md', 'docs/FAQ.md', 'docs/HOWTO.md', 'docs/PLAY-STORE.md', 'docs/RELEASE-NOTES.md', 'docs/PUBLISHING.md', 'docs/SYNC-SETUP.md', 'CONTRIBUTING.md', '.github/workflows/build.yml'];
const walk = (dir: string) => { for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.(ts|html|cjs)$/.test(f)) files.push(p); } };
walk('src'); walk('website/pages'); walk('electron'); files.push('website/site.js');
for (const s of STALE) {
  const hits: string[] = [];
  for (const f of files) readFileSync(join(root, f), 'utf8').split('\n').forEach((l, i) => { if (s.re.test(l)) hits.push(`${f}:${i + 1}`); });
  ok(!hits.length, `${s.why}${hits.length ? `: still said in ${hits.join(', ')}` : ''}`);
}
console.log(failed ? `\n${failed} FAILED` : '\nNo outdated claims');
process.exit(failed ? 1 : 0);
