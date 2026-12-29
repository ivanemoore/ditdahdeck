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
    const find = {
      mac: /(universal|arm64)\.dmg$/i, apk: /\.apk$/i,
      win: /windows-x64\.exe$/i, winarm: /windows-arm64\.exe$/i,
      appimage: /linux-x86_64\.AppImage$/i, deb: /linux-amd64\.deb$/i, armimage: /linux-arm64\.AppImage$/i, armdeb: /linux-arm64\.deb$/i,
    };
    let more = false;
    for (const [k, re] of Object.entries(find)) {
      const a = box.querySelector(`[data-file="${k}"]`), f = rel.assets.find((x) => re.test(x.name));
      if (!a || !f) continue;
      a.href = f.browser_download_url;
      const small = a.querySelector('small');
      if (small) small.textContent = `${Math.round(f.size / 1e6)} MB`; else more = true; // (Windows and Linux were marked untested until both were used on the air, Dec 2026)
    }
    if (more) document.querySelector('[data-more]')?.removeAttribute('hidden');
    // A release from before Windows and Linux builds: those buttons go to the releases page, so say so.
    for (const k of ['win', 'appimage']) if (!rel.assets.some((x) => find[k].test(x.name))) box.querySelector(`[data-file="${k}"] small`)?.replaceChildren('coming in the next release');
    const day = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    note.textContent = `Newest ${rel.prerelease ? 'beta' : 'release'}: ${rel.tag_name}, ${day}.`;
  } catch { /* offline or blocked: the links to GitHub still work */ }
})();
// On a phone the guide's contents start closed.
if (matchMedia('(max-width: 900px)').matches) document.querySelector('.toc')?.removeAttribute('open');

// ---- Stats page: downloads from GitHub, use from the stats server (server/stats). ----
// The stats server's address (the same as STATS_URL in src/statsconfig.ts). Empty: only downloads are shown.
const STATS_URL = 'https://ditdahdeck-stats.ditdahdeck-stats.workers.dev';
(async () => {
  const root = document.querySelector('[data-stats]');
  if (!root) return;
  const set = (k, v) => { const el = root.querySelector(`[data-k="${k}"]`); if (el) el.textContent = v == null ? '–' : Number(v).toLocaleString(); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const status = root.querySelector('[data-status]');
  const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
  document.body.append(tip);
  const showTip = (e, html) => { tip.innerHTML = html; tip.hidden = false; tip.style.left = `${Math.min(e.clientX + 14, innerWidth - 220)}px`; tip.style.top = `${e.clientY + 14}px`; };
  root.addEventListener('pointerleave', () => { tip.hidden = true; });

  /** Horizontal bars: rows of [label, [values…]], coloured by series slot. */
  const hbars = (name, rows, opts = {}) => {
    const box = root.querySelector(`[data-chart="${name}"]`);
    if (!box) return;
    if (!rows.length) { box.innerHTML = '<span class="dim">Nothing yet</span><span></span><span></span>'; return; }
    const max = Math.max(...rows.map(([, v]) => v.reduce((a, b) => a + b, 0)), 1);
    box.innerHTML = rows.map(([label, v]) => {
      const tot = v.reduce((a, b) => a + b, 0);
      // These bars count installs, not QSOs or uses: say so where it's read ("FT8: 7" was taken for 7 QSOs).
      const title = opts.tip ? opts.tip(label, v) : `${esc(label)}: ${tot.toLocaleString()}${opts.of ? ` of ${opts.of.toLocaleString()} install${opts.of === 1 ? '' : 's'}` : ''}`;
      return `<span class="lbl" title="${esc(label)}">${esc(label)}</span>
        <span class="track" data-tip="${esc(title)}">${v.map((x, i) => x ? `<i style="width:${(x / max) * 100}%;background:var(--s${i + 1})"></i>` : '').join('')}</span>
        <span class="val">${tot.toLocaleString()}${opts.of ? ` <small>(${Math.round((tot / opts.of) * 100)}%)</small>` : ''}</span>`;
    }).join('');
    for (const t of box.querySelectorAll('[data-tip]')) t.addEventListener('pointermove', (e) => showTip(e, t.dataset.tip));
  };

  // Downloads: every published release's .dmg and .apk files.
  try {
    const r = await fetch('https://api.github.com/repos/ivanemoore/ditdahdeck/releases?per_page=100');
    const rels = r.ok ? (await r.json()).filter((x) => !x.draft) : [];
    const rows = rels.map((rel) => {
      const n = (re) => rel.assets.filter((a) => re.test(a.name)).reduce((s, a) => s + a.download_count, 0);
      return [rel.tag_name, [n(/\.dmg$/i), n(/\.apk$/i), n(/\.exe$/i), n(/\.(AppImage|deb)$/i)]];
    });
    set('downloads', rows.reduce((s, [, v]) => s + v.reduce((a, b) => a + b, 0), 0));
    hbars('downloads', rows, { tip: (l, v) => `${esc(l)}<br>Mac ${v[0].toLocaleString()} · Android ${v[1].toLocaleString()} · Windows ${v[2].toLocaleString()} · Linux ${v[3].toLocaleString()}` });
  } catch { hbars('downloads', []); }

  if (!STATS_URL) { status.textContent = 'Usage numbers start once the first reports come in.'; return; }
  let s;
  try { const r = await fetch(`${STATS_URL.replace(/\/$/, '')}/v1/summary`); s = r.ok ? await r.json() : null; } catch { s = null; }
  if (!s) { status.textContent = 'Usage numbers can\'t be loaded right now.'; return; }
  set('month', s.active.month); set('week', s.active.week); set('day', s.active.day);
  status.textContent = `Use counts updated ${new Date(s.generated).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. ${Number(s.allTime).toLocaleString()} installs have sent a report since counting began.`;
  root.querySelector('[data-usage]').hidden = false;

  const NAMES = {
    ft710: 'Yaesu FT-710', g90: 'Xiegu G90', qmx: 'QRP Labs QMX', trusdx: '(tr)uSDX', manual: 'Other radio (no CAT)', none: 'No radio set',
    mac: 'Mac', windows: 'Windows', linux: 'Linux', android: 'Android', web: 'Web browser', other: 'Other',
    activate: 'Activate screen', digital: 'Digital screen', 'cw-keyboard': 'CW keyboard', 'voice-keyer': 'Voice keyer', calendar: 'Calendar & contests',
    waterfall: 'Waterfall', satellites: 'Satellite passes', logbook: 'Logbook', map: 'Map', 'band-map': 'Band map', 'field-mode': 'Sunlight mode',
    'who-hears-me': 'Who hears me', statistics: 'Log statistics', 'cw-practice': 'CW practice', 'rig-panel': 'Rig panel',
    'activation-summary': 'Activation summary', qrt: 'QRT', p2p: 'Park to park', respot: 'Re-spot', 'self-spot': 'Self-spot', 'near-me': 'Near me',
    cabrillo: 'Cabrillo export', 'logbook-download': 'Logbook download', upload: 'Logbook upload', 'tiles-send': 'Send to Tiles', 'parc-upload': 'Send to PARC', 'offline-map': 'Maps saved for offline', awards: 'Awards',
    'cq-activators': 'CQ activators', 'activation-files': 'Activation log files', settings: 'Settings', hunting: 'Hunting', 'log-columns': 'Log columns',
    ssb: 'SSB', cw: 'CW', ft8: 'FT8', ft4: 'FT4', fm: 'FM', am: 'AM', rtty: 'RTTY', psk: 'PSK', olivia: 'Olivia', hell: 'Feld Hell', js8: 'JS8', wspr: 'WSPR',
    sync: 'Sync between devices', qrz: 'QRZ logbook', clublog: 'Club Log', wrl: 'World Radio League', eqsl: 'eQSL', lotw: 'LoTW', tiles: 'Tiles on the Air',
    spothole: 'Spothole', hota: 'HOTA', parc: 'PARC', spottedham: 'Spotted Ham', 'dx-cluster': 'DX cluster', 'psk-reporter': 'PSK Reporter', 'udp-log': 'UDP logging',
    'wsjtx-companion': 'WSJT-X / JS8Call', desktop: 'Computer', phone: 'Phone', tablet: 'Tablet', digital: 'Other digital',
  };
  const nice = (k) => NAMES[k] ?? (k.startsWith('lookup-') ? `Lookups: ${k.slice(7)}` : k);
  const list = (o, named = true) => Object.entries(o ?? {}).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1] - a[1]).map(([k, n]) => [named ? nice(k) : k, [n]]);
  const of = s.active.month || 1;
  hbars('platforms', [...list(s.platforms), ...list(s.forms)], { of });
  hbars('rigs', list(s.rigs), { of });
  hbars('features', list(s.features), { of });
  hbars('modes', list(s.modes), { of });
  hbars('setup', list(s.setup), { of });
  // QSOs, not installs: a count per mode with no percentage of installs.
  hbars('qsomodes', list(s.qsoModes), { tip: (label, v) => `${label}: ${v[0].toLocaleString()} QSO${v[0] === 1 ? '' : 's'} in the last 30 days` });
  hbars('versions', list(s.versions, false), { of });
  let dn; try { dn = new Intl.DisplayNames(undefined, { type: 'region' }); } catch { dn = null; }
  hbars('countries', list(s.countries, false).map(([k, v]) => [k === 'other' ? 'Other' : dn?.of(k) ?? k, v]), { of });
  hbars('qsos', ['0', '1-9', '10-49', '50+'].filter((k) => s.qsos?.[k]).map((k) => [k === '0' ? 'None' : `${k.replace('-', '–')} QSOs`, [s.qsos[k]]]), { of });

  // Installs used each day: one bar per day, hover for the count.
  const box = root.querySelector('[data-chart="daily"]');
  box.className = 'daily';
  const days = s.daily.slice(-90);
  if (!days.length) { box.innerHTML = '<p class="dim">Nothing yet</p>'; return; }
  const W = 900, H = 200, L = 36, B = 22, T = 8;
  const tot = days.map((d) => Object.entries(d).filter(([k]) => k !== 'day').reduce((a, [, v]) => a + v, 0));
  const max = Math.max(...tot, 1), step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step, bw = (W - L) / days.length;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const ticks = [0, top / 2, top];
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Installs used each day, last ${days.length} days">
    ${ticks.map((v) => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join('')}
    ${days.map((d, i) => `<g data-i="${i}"><rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}"/><rect class="bar" x="${L + i * bw + 1}" y="${y(tot[i])}" width="${Math.max(bw - 2, 1)}" height="${Math.max(H - B - y(tot[i]), tot[i] ? 2 : 0)}" rx="2"/></g>`).join('')}
    <text x="${L}" y="${H - 4}">${days[0].day}</text><text x="${W}" y="${H - 4}" text-anchor="end">${days.at(-1).day}</text>
  </svg>`;
  for (const g of box.querySelectorAll('g[data-i]')) g.addEventListener('pointermove', (e) => {
    const d = days[Number(g.dataset.i)];
    showTip(e, `<b>${d.day}</b><br>${tot[Number(g.dataset.i)]} installs${Object.entries(d).filter(([k]) => k !== 'day').map(([k, v]) => `<br>${esc(nice(k))} ${v}`).join('')}`);
  });
})();
