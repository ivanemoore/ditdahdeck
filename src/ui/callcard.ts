// Callsign page: who they are (callbook), the path from you, their local time, QSL details and every
// contact you've had with them, with the park/summit each side was at.
import { bandOf } from '../bands';
import { icon } from './icons';
import { bearing, distanceMiles, gridToLatLon } from '../geo';
import { baseCall, lookupCall, type CallInfo, type Creds, type Provider } from '../lookup/callbook';
import { roleText } from '../log/logview';
import type { Qso } from '../log/qso';
import { fmtDist, type Units } from '../units';

export interface CallCardDeps {
  myGrid: () => string;
  units: () => Units;
  lookup: () => { primary: string; fallback: string } & Creds;
  qsos: () => Qso[];                 // my log plus imported history
  isImported: (q: Qso) => boolean;
  confirmed: (q: Qso) => { lotw: boolean; eqsl: boolean };
  dxcc: (call: string) => { name: string; continent: string; dxcc: number } | null;
  sigColor: (sig: string) => string;
  spotted: (call: string) => { sig: string; ref: string; freqHz: number; mode: string } | null;
  showOnMap: (call: string, ll: [number, number]) => void;
  online: () => boolean;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
let dlg: HTMLDialogElement | null = null;
/** The rotator, when one is connected: Point beam buttons under the path (ui/rotatorui.ts sets it). */
let beam: { connected: () => boolean; point: (az: number, label: string) => void } | null = null;
export const setCallCardBeam = (b: typeof beam) => { beam = b; };
let clock: ReturnType<typeof setInterval> | null = null;

function ensureDialog(): HTMLDialogElement {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.id = 'dlgCall';
  dlg.className = 'callcard';
  document.body.append(dlg);
  dlg.addEventListener('close', () => { if (clock) clearInterval(clock); clock = null; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg!.close(); }); // click outside closes
  return dlg;
}

/** Compass with the short path (solid) and long path (faint). */
function compass(deg: number): string {
  const r = (a: number) => ((a - 90) * Math.PI) / 180;
  const pt = (a: number, len: number) => `${(50 + len * Math.cos(r(a))).toFixed(1)},${(50 + len * Math.sin(r(a))).toFixed(1)}`;
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30).map((a) => `<line x1="${pt(a, 40).split(',')[0]}" y1="${pt(a, 40).split(',')[1]}" x2="${pt(a, 44).split(',')[0]}" y2="${pt(a, 44).split(',')[1]}" />`).join('');
  return `<svg viewBox="0 0 100 100" class="cc-compass" aria-label="Beam heading ${Math.round(deg)} degrees">
    <circle cx="50" cy="50" r="44" class="ring" /><g class="ticks">${ticks}</g>
    <text x="50" y="17" class="n">N</text>
    <line x1="50" y1="50" x2="${pt(deg + 180, 30).split(',')[0]}" y2="${pt(deg + 180, 30).split(',')[1]}" class="lp" />
    <line x1="50" y1="50" x2="${pt(deg, 36).split(',')[0]}" y2="${pt(deg, 36).split(',')[1]}" class="sp" />
    <circle cx="50" cy="50" r="3.5" class="hub" /></svg>`;
}

function localTime(info: CallInfo | null, ll: [number, number] | null): { text: string; note: string } | null {
  let off = info?.gmtOffset;
  let note = 'from their callbook entry';
  if (off === undefined && ll) { off = Math.round(ll[1] / 15); note = 'estimated from longitude'; }
  if (off === undefined) return null;
  const t = new Date(Date.now() + off * 3_600_000);
  const hh = t.getUTCHours();
  const text = `${String(hh).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
  const part = hh < 6 ? 'night' : hh < 12 ? 'morning' : hh < 18 ? 'afternoon' : hh < 22 ? 'evening' : 'night';
  return { text, note: `UTC${off >= 0 ? '+' : '−'}${Math.abs(off)} · ${part} · ${note}` };
}

export async function openCallCard(call: string, d: CallCardDeps, refresh = false): Promise<void> {
  const box = ensureDialog();
  const base = baseCall(call);
  const mine = d.qsos().filter((q) => baseCall(q.call) === base).sort((a, b) => b.timeOn.localeCompare(a.timeOn));
  render(box, call, null, mine, d, true);
  if (!box.open) box.showModal();
  const lk = d.lookup();
  let info: CallInfo | null = null;
  if (lk.primary !== 'none' && d.online()) {
    let r = await lookupCall(call, lk.primary as Provider, lk.fallback as Provider, lk, !refresh).catch(() => null);
    // An older cache entry has no details (photo, class, address): look it up again once.
    if (r?.ok && !r.info.full && !refresh) r = await lookupCall(call, lk.primary as Provider, lk.fallback as Provider, lk, false).catch(() => r);
    if (r?.ok) info = r.info;
    else if (r && !r.ok) box.dataset.err = r.error;
  }
  if (box.open) render(box, call, info, mine, d, false);
}

function render(box: HTMLDialogElement, call: string, info: CallInfo | null, mine: Qso[], d: CallCardDeps, loading: boolean) {
  const units = d.units();
  const home = gridToLatLon(d.myGrid());
  const ll: [number, number] | null = info?.lat !== undefined && info?.lon !== undefined ? [info.lat, info.lon]
    : info?.grid ? gridToLatLon(info.grid) : mine.find((q) => q.grid)?.grid ? gridToLatLon(mine.find((q) => q.grid)!.grid!) : null;
  const dx = d.dxcc(call);
  const conf = mine.map((q) => d.confirmed(q));
  const nConf = conf.filter((c) => c.lotw || c.eqsl).length;
  const status = !mine.length ? '<span class="cc-pill new">New one</span>'
    : nConf ? `<span class="cc-pill conf">Confirmed</span>` : '<span class="cc-pill wkd">Worked</span>';
  const bands = [...new Set(mine.map((q) => bandOf(q.freqHz)?.name).filter(Boolean))] as string[];
  const modes = [...new Set(mine.map((q) => q.mode))];
  const summary = !mine.length ? 'No contacts in your log yet.'
    : `${mine.length} contact${mine.length === 1 ? '' : 's'} · first ${mine.at(-1)!.timeOn.slice(0, 10)}${mine.length > 1 ? ` · last ${mine[0].timeOn.slice(0, 10)}` : ''} · ${bands.map((b) => `${b}m`).join(' ')} ${modes.join(' ')}`;
  const sp = d.spotted(call);
  const b = home && ll ? bearing(home, ll) : null;
  const dist = home && ll ? distanceMiles(home, ll) : null;
  const lt = localTime(info, ll);
  const name = info?.name ?? mine.find((q) => q.name)?.name;
  const loc = info?.qth ?? [mine.find((q) => q.state)?.state, info?.country ?? mine.find((q) => q.country)?.country].filter(Boolean).join(', ');
  const grid = info?.grid ?? mine.find((q) => q.grid)?.grid;
  const qslChips = [info?.lotw ? 'LoTW' : '', info?.eqsl ? 'eQSL' : '', info?.mail ? 'Mail' : ''].filter(Boolean);
  const theirRefs = new Map<string, string>();
  for (const q of mine) if (q.theirRef) for (const r of q.theirRef.split(',')) theirRefs.set(r.trim(), q.theirSig ?? '');
  const links = [
    `<a href="https://www.qrz.com/db/${encodeURIComponent(baseCall(call))}" target="_blank" rel="noopener">QRZ</a>`,
    `<a href="https://www.hamqth.com/${encodeURIComponent(baseCall(call))}" target="_blank" rel="noopener">HamQTH</a>`,
    `<a href="https://pota.app/#/profile/${encodeURIComponent(baseCall(call))}" target="_blank" rel="noopener">POTA</a>`,
    `<a href="https://pskreporter.info/pskmap.html?callsign=${encodeURIComponent(baseCall(call))}" target="_blank" rel="noopener">PSK Reporter</a>`,
  ];
  const err = box.dataset.err; delete box.dataset.err;
  box.innerHTML = `
  <div class="cc-head">
    <div class="cc-call mono">${esc(call)}</div>
    ${status}
    <div class="cc-sum">${esc(summary)}${sp ? `<div class="cc-live">On the air now: ${sp.sig !== 'DX' ? `${esc(sp.sig)} ${esc(sp.ref)} · ` : ''}${(sp.freqHz / 1000).toFixed(1)} kHz ${esc(sp.mode)}</div>` : ''}</div>
    <div class="cc-btns">
      <span class="cc-links">${links.join('')}</span>
      ${ll ? '<button class="sm" data-cc="map">Map</button>' : ''}
      <button class="sm" data-cc="refresh" title="Look them up again">Refresh</button>
      <button class="sm" data-cc="close" aria-label="Close">${icon('x')}</button>
    </div>
  </div>
  <div class="cc-grid">
    <section class="cc-card cc-op">
      ${info?.image ? `<img class="cc-photo" src="${esc(info.image)}" alt="" referrerpolicy="no-referrer" />` : `<div class="cc-photo cc-ph mono">${esc(baseCall(call).replace(/\d.*$/, '') || '?')}</div>`}
      <div>
        <h4>Operator</h4>
        <div class="cc-name">${name ? esc(name) : loading ? '<span class="hint">Looking up…</span>' : '<span class="hint">Name not found</span>'}</div>
        <div class="cc-loc">${esc(loc || '')}</div>
        <div class="cc-chips">${info?.licClass ? `<span>${esc(info.licClass)}</span>` : ''}${grid ? `<span class="g mono">${esc(grid)}</span>` : ''}${dx ? `<span>${esc(dx.name)}</span>` : ''}</div>
        ${info?.aliases ? `<p class="hint">Also: ${esc(info.aliases)}</p>` : ''}
        ${err ? `<p class="hint">${esc(err)}</p>` : ''}
        ${info ? `<p class="hint">From ${esc(info.source)}</p>` : ''}
      </div>
    </section>
    <section class="cc-card cc-path">
      <h4>Path from you</h4>
      ${b !== null && dist !== null ? `<div class="cc-pathrow">${compass(b)}<div><div class="cc-big">${Math.round(b)}°</div><div class="hint">short path</div></div></div>
        <dl><dt>Long path</dt><dd>${Math.round((b + 180) % 360)}°</dd><dt>Distance</dt><dd>${fmtDist(dist, units)}</dd></dl>
        ${beam?.connected() ? '<div class="row cc-beam"><button class="sm primary" data-cc="beam">Point beam</button><button class="sm" data-cc="beamlong">Long path</button></div>' : ''}`
        : `<p class="hint">${home ? 'Their location isn\'t known.' : 'Set your grid in Settings to see the path.'}</p>`}
    </section>
    <section class="cc-card cc-time">
      <h4>Their time</h4>
      ${lt ? `<div class="cc-big mono" id="ccClock">${lt.text}</div><div class="hint">${esc(lt.note)}</div>` : '<p class="hint">Unknown</p>'}
      <dl>${info?.county ? `<dt>County</dt><dd>${esc(info.county)}</dd>` : ''}${info?.state ? `<dt>State</dt><dd>${esc(info.state)}</dd>` : ''}
        ${info?.cqZone || info?.ituZone ? `<dt>CQ / ITU</dt><dd>${esc(info?.cqZone ?? '—')} / ${esc(info?.ituZone ?? '—')}</dd>` : ''}
        ${dx ? `<dt>Continent</dt><dd>${esc(dx.continent)}</dd>` : ''}</dl>
    </section>
    <section class="cc-card cc-qsl">
      <h4>QSL ${qslChips.length ? `<span class="cc-via">${qslChips.map((x) => `<b>${x}</b>`).join(' ')}</span>` : ''}</h4>
      ${info?.qslVia ? `<p>Via ${esc(info.qslVia)}</p>` : ''}
      ${info?.address ? `<address>${info.address.map(esc).join('<br>')}</address><button class="sm" data-cc="copy">Copy address</button>` : '<p class="hint">No mailing address listed.</p>'}
      ${mine.length ? `<p class="hint">${nConf} of ${mine.length} confirmed (LoTW/eQSL)</p>` : ''}
    </section>
    ${theirRefs.size ? `<section class="cc-card cc-refs"><h4>Where you've worked them</h4><div class="cc-chips">${[...theirRefs].map(([r, sig]) => `<span class="sb" style="--c:${d.sigColor(sig)}">${esc(sig)}</span><span class="mono">${esc(r)}</span>`).join(' ')}</div></section>` : ''}
  </div>
  <section class="cc-card cc-hist">
    <h4>Your contacts with ${esc(call)}</h4>
    ${mine.length ? `<table class="cc-tbl"><thead><tr><th>Date (UTC)</th><th>Band</th><th>Mode</th><th>Sent / Rcvd</th><th>Program</th><th>QSL</th></tr></thead><tbody>
      ${mine.map((q, i) => { const c = conf[i]; const role = roleText(q); return `<tr>
        <td class="mono">${q.timeOn.slice(0, 16).replace('T', ' ')}</td>
        <td class="mono">${bandOf(q.freqHz)?.name ? `${bandOf(q.freqHz)!.name}m` : (q.freqHz / 1e6).toFixed(3)}</td>
        <td>${esc(q.mode)}</td>
        <td class="mono">${esc(q.rstSent)} / ${esc(q.rstRcvd)}</td>
        <td>${role ? esc(role) : '<span class="dim">—</span>'}</td>
        <td>${c.lotw ? '<b class="ok">LoTW</b> ' : ''}${c.eqsl ? '<b class="ok">eQSL</b> ' : ''}${!c.lotw && !c.eqsl ? '<span class="dim">Worked</span>' : ''}${d.isImported(q) ? ' <span class="hint">imported</span>' : ''}</td></tr>`; }).join('')}
      </tbody></table>` : '<p class="hint">You haven\'t logged them yet.</p>'}
  </section>`;
  box.onclick = (e) => {
    if (e.target === box) { box.close(); return; }
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cc]');
    if (!btn) return;
    const what = btn.dataset.cc;
    if (what === 'close') box.close();
    if (what === 'refresh') void openCallCard(call, d, true);
    if (what === 'map' && ll) { d.showOnMap(call, ll); box.close(); }
    if ((what === 'beam' || what === 'beamlong') && b !== null) beam?.point(what === 'beam' ? b : (b + 180) % 360, `${call}${what === 'beamlong' ? ', long path' : ''}`);
    if (what === 'copy' && info?.address) void navigator.clipboard?.writeText(info.address.join('\n')).then(() => { btn.textContent = 'Copied'; });
  };
  if (clock) clearInterval(clock);
  clock = lt ? setInterval(() => { const el = box.querySelector('#ccClock'); const t = localTime(info, ll); if (el && t) el.textContent = t.text; }, 15_000) : null;
}
