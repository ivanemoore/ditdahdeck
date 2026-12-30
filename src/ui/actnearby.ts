// Activate → Nearby: references within about 10 km of you (GPS, or the middle of your grid), nearest first, each with
// a link to its program's page and your history there; activate it now (alone, or added as a two-fer) or plan it.
import type { Qso } from '../log/qso';
import type { NearbyRef } from '../spots/refs';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The program's own page for a reference, where there is one. */
export function refPageUrl(sig: string, ref: string): string | null {
  const r = encodeURIComponent(ref.trim().toUpperCase());
  switch (sig) {
    case 'POTA': return `https://pota.app/#/park/${r}`;
    case 'SOTA': return `https://www.sotadata.org.uk/en/summit/${r}`;
    case 'WWFF': return `https://wwff.co/directory/?showRef=${r}`;
    case 'GMA': return `https://www.cqgma.org/zinfo.php?ref=${r}`;
    default: return null;
  }
}
/** Where it is, on OpenStreetMap (for programs without a page of their own). */
export const osmUrl = (lat: number, lon: number) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=15/${lat.toFixed(5)}/${lon.toFixed(5)}`;

export interface RefHistory { activations: number; qsos: number; last: string }
/**
 * Your history at each reference you've activated, keyed "SIG|REF": how many times (days with QSOs from it), how many
 * QSOs, and the last day. `imported` adds POTA activation counts from an imported POTA history (by reference).
 */
export function refHistory(qsos: Qso[], imported: Record<string, number> = {}): Map<string, RefHistory> {
  const days = new Map<string, Set<string>>();
  const out = new Map<string, RefHistory>();
  for (const q of qsos) {
    const acts = q.myActs?.length ? q.myActs : q.mySig && q.myRef ? q.myRef.split(',').map((r) => ({ sig: q.mySig!, ref: r.trim() })) : [];
    const day = q.timeOn.slice(0, 10);
    for (const a of acts) {
      if (!a.ref) continue;
      const k = `${a.sig}|${a.ref.toUpperCase()}`;
      const h = out.get(k) ?? { activations: 0, qsos: 0, last: '' };
      h.qsos++;
      if (day > h.last) h.last = day;
      out.set(k, h);
      const d = days.get(k) ?? new Set<string>(); d.add(day); days.set(k, d);
    }
  }
  for (const [k, d] of days) out.get(k)!.activations = d.size;
  for (const [ref, n] of Object.entries(imported)) {
    const k = `POTA|${ref.toUpperCase()}`;
    const h = out.get(k) ?? { activations: 0, qsos: 0, last: '' };
    h.activations = Math.max(h.activations, n);
    out.set(k, h);
  }
  return out;
}

/** The Nearby list. `current` holds "SIG|REF" for what you're activating now. */
export function nearbyHtml(list: NearbyRef[], hist: Map<string, RefHistory>, current: Set<string>, fmtDist: (m: number) => string, colors: Record<string, string>): string {
  if (!list.length) return '<p class="hint">No references found within about 10 km.</p>';
  return list.map((r, i) => {
    const k = `${r.sig}|${r.ref.toUpperCase()}`;
    const h = hist.get(k);
    const page = refPageUrl(r.sig, r.ref) ?? (r.lat !== undefined && r.lon !== undefined ? osmUrl(r.lat, r.lon) : null);
    const pageLabel = refPageUrl(r.sig, r.ref) ? `${new URL(page!).hostname.replace(/^www\./, '')} ↗` : 'map ↗';
    const hx = h && (h.activations || h.qsos)
      ? `Activated ${h.activations || 1}×${h.qsos ? `, ${h.qsos} QSO${h.qsos === 1 ? '' : 's'}` : ''}${h.last ? `, last ${h.last}` : ''}`
      : '<span class="nrefnew">Not activated by you yet</span>';
    const on = current.has(k);
    return `<div class="nref ${on ? 'cur' : ''}" data-ni="${i}">
      <span class="sb" data-proginfo="${esc(r.sig)}" title="What is ${esc(r.sig)}?" style="--c:${colors[r.sig] ?? '#8b9bab'}">${esc(r.sig)}</span>
      <span class="nrefname"><b class="mono">${esc(r.ref)}</b>${esc(r.name)}</span>
      <span class="nrefdist">${r.sig === 'Tiles' ? 'here' : esc(fmtDist(r.distM))}</span>
      <span class="nrefmeta">${hx}${r.likely ? ' · ✓ likely here' : ''}${r.note ? ` · ${esc(r.note)}` : ''}${page ? ` · <a href="${esc(page)}" target="_blank" rel="noopener">${esc(pageLabel)}</a>` : ''}</span>
      <span class="nrefbtns" style="grid-column:1 / -1">
        ${on ? '<span class="nrefon">✓ Activating</span><button type="button" class="sm" data-nact="remove" title="Stop activating this one (the others stay)">Remove</button>'
    : current.size ? `<button type="button" class="sm primary" data-nact="add" title="Add it to what you're activating (an n-fer)">+ Add</button>
        <button type="button" class="sm" data-nact="activate" title="Activate only this one (instead of what's set now)">Only this</button>`
    : '<button type="button" class="sm primary" data-nact="activate" title="Activate this one">Activate</button>'}
        <button type="button" class="sm" data-nact="plan" title="Plan it for later in Schedules">Plan…</button>
      </span>
    </div>`;
  }).join('');
}

/** What you're activating now, at the top of Nearby, each with ✕; or how to start. */
export function nearbyCurrentHtml(acts: { sig: string; ref: string }[], nameOf: (sig: string, ref: string) => string, colors: Record<string, string>): string {
  const list = acts.filter((a) => a.ref);
  if (!list.length) return '<b>Activating now:</b> <span class="hint">nothing yet. Activate one below, then + Add more for an n-fer.</span>';
  return `<b>Activating now:</b> ${acts.map((a, i) => (a.ref ? `<span class="nchip"><span class="sb" style="--c:${colors[a.sig] ?? '#8b9bab'}">${esc(a.sig)}</span> <b class="mono">${esc(a.ref)}</b>${nameOf(a.sig, a.ref) ? ` <span class="hint">${esc(nameOf(a.sig, a.ref))}</span>` : ''}<button type="button" class="mini" data-nrm="${i}" aria-label="Stop activating ${esc(a.ref)}" title="Stop activating this one">✕</button></span>` : '')).join('')}
    <button type="button" class="sm" data-ngolog title="Back to the Log tab">Log ›</button>`;
}
