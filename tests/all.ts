// Runs every unit test file in tests/ (each in its own process, like before), so a new test can't be forgotten.
// Skipped: browser.ts, layout.ts and macfit.ts (need a browser or the desktop app; npm run test:browser, test:layout, test:macfit), cwbench.ts (a benchmark, not a test) and shots.ts (makes screenshots).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const SKIP = new Set(['all.ts', 'browser.ts', 'layout.ts', 'macfit.ts', 'androidfit.ts', 'fitcheck.ts', 'cwbench.ts', 'shots.ts']);
// run.ts first (the main suite), then the rest alphabetically.
const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !SKIP.has(f)).sort((a, b) => (a === 'run.ts' ? -1 : b === 'run.ts' ? 1 : a.localeCompare(b)));
const failed: string[] = [];
const t0 = Date.now();
for (const f of files) {
  const r = spawnSync(process.execPath, ['--import', 'tsx', join(dir, f)], { stdio: 'inherit', cwd: join(dir, '..') });
  if (r.status !== 0) failed.push(f);
}
console.log(`\n${files.length - failed.length} of ${files.length} test files passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (failed.length) { console.log(`FAILED: ${failed.join(', ')}`); process.exit(1); }
