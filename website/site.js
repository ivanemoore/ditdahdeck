// Download page: point the buttons straight at the newest release's files. Without this (or before the first
// release) the buttons open the releases page on GitHub.
(async () => {
  const box = document.querySelector('[data-release]');
  if (!box) return;
  const note = box.querySelector('[data-note]');
  try {
    const r = await fetch('https://api.github.com/repos/ivanemoore/ditdahdeck/releases/latest');
    if (r.status === 404) { note.textContent = 'The first public release isn\'t out yet. It will appear here when it is.'; return; }
    if (!r.ok) return;
    const rel = await r.json();
    const find = { arm: /arm64\.dmg$/i, intel: /x64\.dmg$/i, apk: /\.apk$/i };
    for (const [k, re] of Object.entries(find)) {
      const a = box.querySelector(`[data-file="${k}"]`), f = rel.assets.find((x) => re.test(x.name));
      if (!a || !f) continue;
      a.href = f.browser_download_url;
      a.querySelector('small').textContent = `${Math.round(f.size / 1e6)} MB`;
    }
    const day = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    note.textContent = `Newest release: ${rel.tag_name}, ${day}.`;
  } catch { /* offline or blocked: the links to GitHub still work */ }
})();
// On a phone the guide's contents start closed.
if (matchMedia('(max-width: 900px)').matches) document.querySelector('.toc')?.removeAttribute('open');
