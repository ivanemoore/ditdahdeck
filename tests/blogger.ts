// Release notes → Blogger (scripts/post-blogger.mjs). No network: Google's endpoints are mocked. Checks it does
// nothing without the secrets, saves a draft by default, publishes only when asked, skips a release already posted,
// sends the token only to Google, and never logs the secrets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain .mjs
import { blogPost, postRelease } from '../scripts/post-blogger.mjs';

let fails = 0;
const t = async (n: string, f: () => Promise<void> | void) => { try { await f(); console.log('PASS ', n); } catch (e) { fails++; console.log('FAIL ', n, (e as Error).message); } };
const env = { BLOGGER_CLIENT_ID: 'cid', BLOGGER_CLIENT_SECRET: 'csecret', BLOGGER_REFRESH_TOKEN: 'rtoken', BLOGGER_BLOG_ID: '123', RELEASE_TAG: 'v1.0.0-beta.7', RELEASE_BODY: '### New\n- **Thing:** works\n', RELEASE_URL: 'https://github.com/ivanemoore/ditdahdeck/releases/tag/v1.0.0-beta.7' };
type Call = { url: string; init?: RequestInit };
function mock(existing: string[] = []) {
  const calls: Call[] = [];
  const f = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const j = (o: unknown) => ({ ok: true, status: 200, json: async () => o });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return j({ access_token: 'atoken' });
    if (init?.method === 'POST') return j({ url: 'https://www.k7sty.com/2026/12/x.html' });
    return j({ items: existing.map((title) => ({ title })) });
  };
  return { calls, f };
}
const logs: string[] = [];
const log = (m: string) => logs.push(m);

await t('the post: title, links and the notes as HTML', () => {
  const p = blogPost({ tag: 'v1.0.0-beta.7', body: env.RELEASE_BODY, url: env.RELEASE_URL });
  assert.equal(p.title, 'DitDahDeck 1.0.0-beta.7 released');
  assert.match(p.content, /href="https:\/\/www\.ditdahdeck\.com\/download\.html"/);
  assert.match(p.content, /<li><strong>Thing:<\/strong> works<\/li>/);
  assert.deepEqual(p.labels, ['DitDahDeck']);
});
await t('no secrets → nothing sent', async () => {
  const m = mock();
  assert.equal(await postRelease({ RELEASE_TAG: 'v1' }, m.f, log), 'skipped');
  assert.equal(m.calls.length, 0);
});
await t('saves a draft by default; the token goes only to Google', async () => {
  const m = mock();
  assert.equal(await postRelease(env, m.f, log), 'draft');
  const post = m.calls.find((c) => c.init?.method === 'POST' && c.url.includes('/posts'))!;
  assert.match(post.url, /^https:\/\/www\.googleapis\.com\/blogger\/v3\/blogs\/123\/posts\?isDraft=true$/);
  assert.equal(JSON.parse(String(post.init!.body)).title, 'DitDahDeck 1.0.0-beta.7 released');
  for (const c of m.calls) assert.match(c.url, /^https:\/\/(oauth2|www)\.googleapis\.com\//);
});
await t('publishes when BLOGGER_PUBLISH is true', async () => {
  const m = mock();
  assert.equal(await postRelease({ ...env, BLOGGER_PUBLISH: 'true' }, m.f, log), 'posted');
  assert.ok(m.calls.some((c) => c.url.endsWith('isDraft=false')));
});
await t('a release already on the blog (live or draft) is not posted again', async () => {
  const m = mock(['DitDahDeck 1.0.0-beta.7 released']);
  assert.equal(await postRelease(env, m.f, log), 'exists');
  assert.ok(!m.calls.some((c) => c.init?.method === 'POST' && c.url.includes('/posts')));
  assert.match(m.calls[1].url, /status=draft/);
});
await t('secrets never appear in what it logs', () => {
  for (const s of ['csecret', 'rtoken', 'atoken']) assert.ok(!logs.join('\n').includes(s), s);
});
await t('the workflow runs on a published release and passes the secrets', () => {
  const w = readFileSync('.github/workflows/after-release.yml', 'utf8');
  assert.match(w, /release:\n\s+types: \[published\]/);
  // Publishing a draft made by the build doesn't start workflows (beta.7: no discussion, no blog draft): hourly catch-up.
  assert.match(w, /schedule:\n\s+- cron:/);
  assert.match(w, /discussion_category_name=Announcements/);
  for (const k of ['BLOGGER_CLIENT_ID', 'BLOGGER_CLIENT_SECRET', 'BLOGGER_REFRESH_TOKEN', 'BLOGGER_BLOG_ID']) assert.match(w, new RegExp(`${k}: \\$\\{\\{ secrets\\.${k} \\}\\}`));
  assert.match(w, /discussions: write/);
  // The repository uses SHA-256 commit IDs: checkout@v4 can't fetch them (the first run failed that way).
  for (const f of ['after-release.yml', 'build.yml']) for (const m of readFileSync(`.github/workflows/${f}`, 'utf8').matchAll(/actions\/checkout@v(\d+)/g)) assert.ok(Number(m[1]) >= 6, `${f}: checkout@v${m[1]}`);
});

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('All Blogger checks passed');
