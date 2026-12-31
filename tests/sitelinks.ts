// The website builds and every link inside it works (a renamed guide heading breaks links to it, and the website's
// deploy then fails): runs scripts/build-site.mjs, which checks them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, ['scripts/build-site.mjs'], { encoding: 'utf8' });
assert.equal(r.status, 0, `the website builds with no broken links:\n${r.stderr}`);
console.log('PASS  website: builds, no broken links');
