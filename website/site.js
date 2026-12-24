// Download page: point the buttons straight at the newest release's files. Without this (or before the first
// release) the buttons open the releases page on GitHub.
(async () => {
  const box = document.querySelector('[data-release]');
  if (!box) return;
  const note = box.querySelector('[data-note]');
  // Count downloads in Google Analytics, when the page has it (scripts/build-site.mjs).
  for (const a of box.querySelectorAll('[data-file]')) a.addEventListener('click', () => window.gtag?.('event', 'app_download', { app_file: a.dataset.file }));
  try {
    // The newest published release, beta or not (GitHub's "latest" skips betas).
    const r = await fetch('https://api.github.com/repos/ivanemoore/ditdahdeck/releases?per_page=10');
    if (!r.ok) return;
    const rel = (await r.json()).find((x) => !x.draft);
    if (!rel) { note.textContent = 'The first public release isn\'t out yet. It will appear here when it is.'; return; }
    if (rel.prerelease) document.querySelector('[data-beta]')?.removeAttribute('hidden');
    // Known problems in a release that's still the newest (shown until the next one is out).
    const KNOWN = { 'v1.0.0-beta.1': 'Sync between devices still has a few bugs that will be fixed in next beta.' };
    const known = document.querySelector('[data-known]');
    if (known && KNOWN[rel.tag_name]) { known.innerHTML = `<strong>${KNOWN[rel.tag_name]}</strong>`; known.removeAttribute('hidden'); }
    const find = { mac: /(universal|arm64)\.dmg$/i, apk: /\.apk$/i };
    for (const [k, re] of Object.entries(find)) {
      const a = box.querySelector(`[data-file="${k}"]`), f = rel.assets.find((x) => re.test(x.name));
      if (!a || !f) continue;
      a.href = f.browser_download_url;
      a.querySelector('small').textContent = `${Math.round(f.size / 1e6)} MB`;
    }
    const day = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    note.textContent = `Newest ${rel.prerelease ? 'beta' : 'release'}: ${rel.tag_name}, ${day}.`;
  } catch { /* offline or blocked: the links to GitHub still work */ }
})();
// On a phone the guide's contents start closed.
if (matchMedia('(max-width: 900px)').matches) document.querySelector('.toc')?.removeAttribute('open');
