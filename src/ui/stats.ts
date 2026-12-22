// Statistics dialog: tabs for an overview, programs, states, DXCC, grids and events.
import { US_STATES, computeAwards, type ModeClass } from '../awards';
import { eventMatch, progress, progressLabel, isActive, type EventDef } from '../events';
import { dxccTable, eventDetail, overview, programStats, stateGrid, STAT_BANDS, type Cell } from '../log/stats';
import type { Qso } from '../log/qso';
import { fmtDist, type Units } from '../units';

export interface StatsDeps {
  qsos: () => Qso[];
  confirmed: (q: Qso) => boolean;
  dxccOf: (call: string) => { dxcc: number; name: string; continent: string; prefix: string } | null;
  loadDxcc: () => Promise<void>;
  miles: (q: Qso) => number | null;
  units: () => Units;
  events: () => EventDef[];
  sigColor: (sig: string) => string;
  importedPota: () => { hunted: string[]; activated: Record<string, number> };
  showGrids: (grids: string[]) => void;
  openCall: (call: string) => void;
}

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const TABS = [['overview', 'Overview'], ['programs', 'Programs'], ['states', 'States'], ['dxcc', 'Countries'], ['grids', 'Grids'], ['events', 'Events']] as const;
type Tab = typeof TABS[number][0];
let tab: Tab = 'overview';
let mode: ModeClass = '';
let dlg: HTMLDialogElement | null = null;

const cellIcon = (c?: Cell) => (!c ? '<i class="st-no">·</i>' : c.confirmed ? '<i class="st-cf" title="Confirmed">★</i>' : '<i class="st-wk" title="Worked">●</i>');
const bar = (n: number, max: number) => `<i class="st-bar"><b style="width:${max ? Math.max(2, (100 * n) / max) : 0}%"></b></i>`;

export async function openStats(d: StatsDeps, start?: Tab) {
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.className = 'wide statsdlg';
    document.body.append(dlg);
    dlg.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t === dlg) { dlg!.close(); return; }
      const tb = t.closest<HTMLElement>('[data-sttab]');
      if (tb) { tab = tb.dataset.sttab as Tab; void render(d); return; }
      const c = t.closest<HTMLElement>('[data-scall]');
      if (c) { d.openCall(c.dataset.scall!); return; }
      if (t.closest('[data-sclose]')) dlg!.close();
      if (t.closest('[data-sgrids]')) { d.showGrids(JSON.parse(t.closest<HTMLElement>('[data-sgrids]')!.dataset.sgrids!)); dlg!.close(); }
    });
    dlg.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.id === 'stMode') { mode = t.value as ModeClass; void render(d); } });
  }
  if (start) tab = start;
  dlg.innerHTML = '<p class="hint" style="padding:20px">Working it out…</p>';
  if (!dlg.open) dlg.showModal();
  await d.loadDxcc();
  await render(d);
}

async function render(d: StatsDeps) {
  if (!dlg) return;
  const list = d.qsos();
  const modeSel = `<select id="stMode" class="sm"><option value="">All modes</option><option value="CW">CW</option><option value="PHONE">Phone</option><option value="DIGITAL">Digital</option></select>`;
  let body = '';
  if (tab === 'overview') {
    const o = overview(list, d.confirmed, d.miles);
    const maxB = Math.max(1, ...o.byBand.map((x) => x.n)), maxM = Math.max(1, ...o.byMonth.map((x) => x.n));
    body = `<div class="st-kpis">
        ${[['QSOs', o.qsos], ['Stations', o.calls], ['Days on the air', o.days], ['Confirmed', o.confirmed]].map(([l, n]) => `<div><b>${Number(n).toLocaleString()}</b><span>${l}</span></div>`).join('')}
      </div>
      <div class="st-two">
        <section><h3>Bands</h3>${o.byBand.map((x) => `<div class="st-row"><span class="mono">${esc(x.band)}m</span>${bar(x.n, maxB)}<span class="mono">${x.n}</span></div>`).join('') || '<p class="hint">No QSOs yet.</p>'}</section>
        <section><h3>Last 12 months</h3><div class="st-months">${o.byMonth.map((m) => `<div title="${m.month}: ${m.n}"><i style="height:${(100 * m.n) / maxM}%"></i><span>${new Date(`${m.month}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'narrow', timeZone: 'UTC' })}</span></div>`).join('')}</div>
          <h3>Modes</h3><p>CW ${o.byClass.CW} · Phone ${o.byClass.PHONE} · Digital ${o.byClass.DIGITAL}</p>
          ${o.busiest ? `<p class="hint">Busiest day: ${o.busiest.date} with ${o.busiest.n} QSOs</p>` : ''}
          ${o.farthest ? `<p class="hint">Farthest: <a href="#" data-scall="${esc(o.farthest.q.call)}">${esc(o.farthest.q.call)}</a>, ${fmtDist(o.farthest.miles, d.units())} (${o.farthest.q.timeOn.slice(0, 10)})</p>` : ''}</section>
      </div>`;
  } else if (tab === 'programs') {
    const ps = programStats(list);
    const imp = d.importedPota();
    body = ps.length || imp.hunted.length ? ps.map((p) => {
      const valid = [...p.activated.values()].filter((a) => a.valid > 0).length;
      const extraHunted = p.sig === 'POTA' ? imp.hunted.filter((r) => !p.hunted.has(r)).length : 0;
      return `<section class="st-prog"><h3><span class="sb" style="--c:${d.sigColor(p.sig)}">${esc(p.sig)}</span>
          <span class="awn">${p.activated.size} activated${p.activated.size ? ` (${valid} valid)` : ''} · ${p.hunted.size + extraHunted} hunted${p.p2p ? ` · ${p.p2p} P2P` : ''}</span></h3>
        ${p.activated.size ? `<details open><summary>Activated <span class="hint">valid = ${p.goal}+ QSOs in a UTC day</span></summary><div class="dxlist">${[...p.activated].sort((a, b) => b[1].last.localeCompare(a[1].last)).map(([r, a]) => `<span class="${a.valid ? 'yes' : 'part'}" title="${a.days} day(s), ${a.qsos} QSOs, last ${a.last}">${esc(r)}${a.valid > 1 ? ` ×${a.valid}` : ''}</span>`).join('')}</div></details>` : ''}
        ${p.hunted.size ? `<details><summary>Hunted</summary><div class="dxlist">${[...p.hunted].sort((a, b) => a[0].localeCompare(b[0])).map(([r, h]) => `<span title="${h.qsos} QSO(s), first ${h.first}">${esc(r)}</span>`).join('')}</div></details>` : ''}
        ${extraHunted ? `<p class="hint">Plus ${extraHunted} more hunted parks from your pota.app list.</p>` : ''}
      </section>`;
    }).join('') : '<p class="hint">No program QSOs yet (parks, summits, lighthouses…).</p>';
  } else if (tab === 'states') {
    const g = stateGrid(list, d.confirmed, d.dxccOf, mode);
    const bands = STAT_BANDS.filter((b) => [...g.states.values()].some((m) => m.has(b)) || ['80', '40', '20', '15', '10'].includes(b));
    body = `<div class="st-bar2">${modeSel}<span class="awn">${g.worked.size}/50 worked · ${g.confirmed.size}/50 confirmed</span><span class="hint">● worked ★ confirmed (LoTW/eQSL)</span></div>
      <div class="st-scroll"><table class="st-tbl"><thead><tr><th>State</th><th>Any</th>${bands.map((b) => `<th>${b}</th>`).join('')}</tr></thead><tbody>
      ${US_STATES.map((s) => { const m = g.states.get(s)!; const any = m.size ? { worked: true, confirmed: [...m.values()].some((c) => c.confirmed) } : undefined;
        return `<tr class="${any ? '' : 'need'}"><th>${s}</th><td>${cellIcon(any)}</td>${bands.map((b) => `<td>${cellIcon(m.get(b))}</td>`).join('')}</tr>`; }).join('')}
      <tr class="st-tot"><th>Total</th><td>${g.worked.size}</td>${bands.map((b) => `<td>${[...g.states.values()].filter((m) => m.has(b)).length}</td>`).join('')}</tr>
      </tbody></table></div>
      ${g.worked.size < 50 ? `<p class="hint">Still needed: ${US_STATES.filter((s) => !g.worked.has(s)).join(' ')}</p>` : ''}
      ${g.worked.size > g.confirmed.size ? `<p class="hint">Worked, not confirmed yet: ${[...g.worked].filter((s) => !g.confirmed.has(s)).sort().join(' ')}</p>` : ''}`;
  } else if (tab === 'dxcc') {
    const rows = dxccTable(list, d.confirmed, d.dxccOf, mode);
    const bands = STAT_BANDS.filter((b) => rows.some((r) => r.bands.has(b)));
    const conts = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC', 'AN'];
    body = `<div class="st-bar2">${modeSel}<span class="awn">${rows.length} worked · ${rows.filter((r) => r.confirmed).length} confirmed</span><span class="hint">${conts.map((c) => `${c} ${rows.filter((r) => r.continent === c).length}`).join(' · ')}</span></div>
      <div class="st-scroll"><table class="st-tbl"><thead><tr><th>Country</th><th>Cont.</th>${bands.map((b) => `<th>${b}</th>`).join('')}<th>First</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><th class="left">${esc(r.name)}</th><td>${esc(r.continent)}</td>${bands.map((b) => `<td>${r.bands.has(b) ? cellIcon(r.bands.get(b)) : ''}</td>`).join('')}<td class="mono dim">${r.first}</td></tr>`).join('')}
      </tbody></table></div>`;
  } else if (tab === 'grids') {
    const a = computeAwards(list, d.dxccOf);
    const grids = [...a.grids.keys()].sort();
    const fields = new Map<string, number>();
    for (const g of grids) fields.set(g.slice(0, 2), (fields.get(g.slice(0, 2)) ?? 0) + 1);
    body = `<p><span class="awn">${grids.length} grid squares · ${fields.size} fields</span> <button type="button" class="sm" data-sgrids='${JSON.stringify(grids)}'>Show on the map</button></p>
      ${[...fields.keys()].sort().map((f) => `<h4 class="mono">${f} <span class="hint">${fields.get(f)}</span></h4><div class="dxlist mono">${grids.filter((g) => g.startsWith(f)).map((g) => `<span>${g}</span>`).join('')}</div>`).join('')}`;
  } else {
    const evs = d.events().filter((e) => e.calls.length);
    body = evs.length ? evs.map((e) => {
      const pr = progress(e, list);
      const det = eventDetail([...e.calls, ...(e.bonus ?? [])], e.start, e.end, list, eventMatch);
      return `<section class="st-ev"><h3>${esc(e.emoji)} ${esc(e.name)} <span class="awn">${progressLabel(pr)}</span>${pr.done ? ' <span class="ok">complete</span>' : isActive(e) ? ' <span class="hint">on now</span>' : ''}</h3>
        <p class="hint">${esc(e.start)} → ${esc(e.end)}${pr.needed ? ` · ${pr.needed} more needed` : ''}</p>
        <table class="st-tbl st-evt"><tbody>${det.map((x) => `<tr class="${x.contacts.length ? '' : 'need'}"><th class="left mono">${x.call.includes('*') ? esc(x.call) : `<a href="#" data-scall="${esc(x.call)}">${esc(x.call)}</a>`}${(e.bonus ?? []).map((b) => b.toUpperCase()).includes(x.call) ? ' <span class="hint">bonus</span>' : ''}</th>
          <td>${x.contacts.length ? x.contacts.map((c) => `<span class="st-chip">${esc(c.band)}m ${esc(c.mode)}</span>`).join(' ') : '<span class="dim">not yet</span>'}</td></tr>`).join('')}</tbody></table>
        ${e.note ? `<p class="hint">${esc(e.note)}</p>` : ''}</section>`;
    }).join('') : '<p class="hint">No events set up. Add them in Settings → Spots & alerts → Events (12 Days of Christmas, Bigfoot, 13 Colonies…).</p>';
  }
  dlg.innerHTML = `<div class="st-head"><h2>Statistics</h2><div class="st-tabs">${TABS.map(([id, l]) => `<button type="button" class="sm ${id === tab ? 'on' : ''}" data-sttab="${id}">${l}</button>`).join('')}</div><div class="spacer"></div><button type="button" class="sm" data-sclose>Close</button></div>
    <div class="st-body">${body}</div><p class="hint st-foot">${list.length} QSOs: your DitDahDeck log plus imported history.</p>`;
  const ms = dlg.querySelector<HTMLSelectElement>('#stMode');
  if (ms) ms.value = mode;
}
