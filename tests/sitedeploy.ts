// The website's version.json (the apps' "a newer version is out" notice) names the newest *published* release, not
// package.json: a version bump on main or a draft release mustn't tell everyone to update before the download is out.
// Publishing a release redeploys the site so the notice follows (after-release.yml). Dec 2026 review.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const build = readFileSync('.github/workflows/build.yml', 'utf8');
const site = readFileSync('.github/workflows/after-release.yml', 'utf8');
assert.ok(!/^\s+- run: cp dist\/version\.json site\/\s*$/m.test(build), 'version.json must not come straight from package.json');
assert.match(build, /select\(\.draft \| not\)/, 'version.json from the newest non-draft release');
assert.match(site, /release:\n\s+types: \[published\]/);
assert.match(site, /gh workflow run build\.yml .*--ref main -f android=false -f mac=false -f windows=false -f linux=false -f release=false/, 'redeploy only the site, build no apps');
assert.match(site, /actions: write/);
console.log('PASS  version.json follows published releases; publishing redeploys the site');
