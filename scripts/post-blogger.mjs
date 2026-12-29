// Posts a release's notes to the developer's Blogger blog (k7sty.com). Run by .github/workflows/after-release.yml when a
// release is published. Needs four repository secrets (docs/PUBLISHING.md): BLOGGER_CLIENT_ID, BLOGGER_CLIENT_SECRET,
// BLOGGER_REFRESH_TOKEN, BLOGGER_BLOG_ID. Without them it says so and does nothing. Saves a Blogger draft unless
// BLOGGER_PUBLISH is "true". Skips a release that already has a post (live or draft) with the same title.
import { pathToFileURL } from 'node:url';
import { Marked } from 'marked';

const API = 'https://www.googleapis.com/blogger/v3';
const SITE = 'https://www.ditdahdeck.com';

/** The post for a release: title, HTML and labels. */
export function blogPost({ tag, body, url }) {
  const version = String(tag).replace(/^v/, '');
  const notes = new Marked({ gfm: true }).parse(String(body ?? '').replace(/\r\n/g, '\n'));
  const content = `<p>DitDahDeck ${version} is out, for Mac, Windows, Linux and Android. `
    + `<a href="${SITE}/download.html">Download it</a> or see the <a href="${url}">release on GitHub</a>.</p>\n${notes}`;
  return { title: `DitDahDeck ${version} released`, content, labels: ['DitDahDeck'] };
}

export async function postRelease(env, fetchFn = fetch, log = console.log) {
  const need = ['BLOGGER_CLIENT_ID', 'BLOGGER_CLIENT_SECRET', 'BLOGGER_REFRESH_TOKEN', 'BLOGGER_BLOG_ID'];
  const missing = need.filter((k) => !env[k]);
  if (missing.length) { log(`Not posting to Blogger: missing secrets ${missing.join(', ')}`); return 'skipped'; }
  if (!env.RELEASE_TAG) throw new Error('RELEASE_TAG is not set');

  const tok = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.BLOGGER_CLIENT_ID, client_secret: env.BLOGGER_CLIENT_SECRET, refresh_token: env.BLOGGER_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  });
  if (!tok.ok) throw new Error(`Google sign-in failed (HTTP ${tok.status}): the refresh token may have been revoked; get a new one (docs/PUBLISHING.md)`);
  const { access_token } = await tok.json();
  const auth = { Authorization: `Bearer ${access_token}` };
  const blog = encodeURIComponent(env.BLOGGER_BLOG_ID);

  const post = blogPost({ tag: env.RELEASE_TAG, body: env.RELEASE_BODY, url: env.RELEASE_URL || `https://github.com/ivanemoore/ditdahdeck/releases/tag/${env.RELEASE_TAG}` });
  const list = await fetchFn(`${API}/blogs/${blog}/posts?view=ADMIN&status=live&status=draft&status=scheduled&fetchBodies=false&maxResults=50`, { headers: auth });
  if (!list.ok) throw new Error(`Couldn't read the blog's posts (HTTP ${list.status}): check BLOGGER_BLOG_ID`);
  const items = (await list.json()).items ?? [];
  if (items.some((p) => p.title === post.title)) { log(`Already on the blog: "${post.title}"`); return 'exists'; }

  const draft = env.BLOGGER_PUBLISH !== 'true';
  const res = await fetchFn(`${API}/blogs/${blog}/posts?isDraft=${draft}`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'blogger#post', ...post }),
  });
  if (!res.ok) throw new Error(`Blogger refused the post (HTTP ${res.status})`);
  const made = await res.json();
  log(draft ? `Saved a Blogger draft: "${post.title}" (publish it at blogger.com)` : `Posted to the blog: ${made.url}`);
  return draft ? 'draft' : 'posted';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  postRelease(process.env).catch((e) => { console.error(e.message); process.exit(1); });
}
