// Schedules window: your planned activations in a list (coming up first). For each: sun times at the park, the bands
// likely to be open through it, satellite passes, a spot comment, and scheduling it with its program (POTA, SOTA…);
// save it, show the park on the map (so its map is kept for use without signal), or start the activation.
import { bearing, distanceMiles, gridToLatLon, latLonToGrid } from '../geo';
import { bandOutlook, bestBands, loadPlans, savePlans, spotComment, sunTimes, type SavedPlan } from '../plan';
import { estimateBands, type Cond, type Propagation } from '../solar';
import { SCHEDULE_SITES } from '../trip';
import { icon } from './icons';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date | null) => (d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '—');
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const cls = (c: Cond) => (c === 'Good' ? 'pgood' : c === 'Fair' ? 'pfair' : 'ppoor');

export interface PlannerDeps {
  getJson: (url: string) => Promise<unknown>;
  myGrid: () => string;
  km: () => boolean;
  radioBands: () => string[];
  hasVhf: () => boolean;
  /** Pan the main map to a place (and keep its tiles for use without signal). */
  showOnMap: (lat: number, lon: number, label: string) => void;
  startActivation: (sig: string, ref: string) => void;
  flash: (msg: string, bad?: boolean) => void;
  myCall: () => string;
  /** Your alerts already posted (sig|ref|yyyy-mm-dd), from Spothole. */
  postedAlerts: (call: string) => Promise<Set<string>>;
  openUrl: (url: string) => void;
}

interface Park { sig: string; ref: string; name: string; short?: string; lat: number; lon: number; grid: string; where?: string }

export function initPlanner(d: PlannerDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgPlan';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('flag')} Schedules</h2><button type="button" class="sm" id="plNew" title="Plan a new activation">New</button><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="plbody">
    <div class="pllist" id="plList"></div>
    <div class="plmain">
    <div class="plform">
      <label>Park <input id="plRef" class="mono" placeholder="US-1234" autocapitalize="characters" size="10" /></label>
      <span class="hint">or</span>
      <label>Grid <input id="plGrid" class="mono" placeholder="e.g. DM43" size="8" /></label>
      <button type="button" class="sm" id="plLook">Look up</button>
      <label>Date <input id="plDate" type="date" /></label>
      <label>Start <input id="plTime" type="time" /></label>
      <label>For <select id="plMins"><option value="60">1 hour</option><option value="120" selected>2 hours</option><option value="180">3 hours</option><option value="240">4 hours</option></select></label>
    </div>
    <div class="plform">
      <span class="hint">Modes</span>${['SSB', 'CW', 'FT8'].map((m) => `<label><span><input type="checkbox" data-plmode="${m}" ${m !== 'FT8' ? 'checked' : ''}/> ${m}</span></label>`).join('')}
      <label><span><input type="checkbox" id="plQrp" /> QRP</span></label>
    </div>
    <div id="plOut" class="plout"><p class="hint">Enter a POTA park reference (or a grid square for anywhere else) and press Look up.</p></div>
    </div></div>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;
  let park: Park | null = null;
  let comment = '';
  let commentEdited = false;
  // The schedule being edited (saving updates it), and your alerts already posted.
  let planId = '';
  let posted = new Set<string>();
  // Where you'll set up, when that isn't the reference's own point (moved in the trip planner).
  let setupAt: [number, number] | null = null;
  // Orbit maths loads only for radios with 2 m / 70 cm.
  let satMod: typeof import('../sats') | null = null;

  const modes = () => [...dlg.querySelectorAll<HTMLInputElement>('[data-plmode]')].filter((c) => c.checked).map((c) => c.dataset.plmode!);
  const start = () => { const v = `${$<HTMLInputElement>('plDate').value}T${$<HTMLInputElement>('plTime').value || '09:00'}`; const t = new Date(v); return Number.isNaN(t.getTime()) ? new Date() : t; };
  const minutes = () => Number($<HTMLSelectElement>('plMins').value) || 120;
  const prop = (): Propagation | null => { try { return JSON.parse(localStorage.getItem('rigdeck.prop.v1') ?? 'null'); } catch { return null; } };

  const dayHm = (t: Date) => `${t.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ${hm(t)}`;
  const isPosted = (p: { sig: string; ref: string; start: string }) => posted.has(`${p.sig}|${p.ref}|${p.start.slice(0, 10)}`);
  /** The list of schedules: coming up first (soonest at the top), then past ones. */
  function fillSaved() {
    const all = loadPlans();
    const now = Date.now() - 6 * 3600_000;
    const up = all.filter((p) => Date.parse(p.start) >= now).sort((a, b) => a.start.localeCompare(b.start));
    const past = all.filter((p) => Date.parse(p.start) < now).sort((a, b) => b.start.localeCompare(a.start));
    const row = (p: SavedPlan) => `<div class="plitem ${p.id === planId ? 'on' : ''} ${Date.parse(p.start) < now ? 'past' : ''}" data-plid="${esc(p.id)}">
        <span class="tptime">${esc(dayHm(new Date(p.start)))}</span>
        <span class="plitemname"><b class="mono">${esc(p.ref || p.grid)}</b> ${esc(p.name)}</span>
        ${isPosted(p) ? '<span class="good" title="Scheduled with the program">✓</span>' : SCHEDULE_SITES[p.sig] && Date.parse(p.start) >= now ? '<span class="hint" title="Not scheduled with the program yet">○</span>' : ''}
        <button type="button" class="sm" data-pldel="${esc(p.id)}" aria-label="Delete">✕</button></div>`;
    $('plList').innerHTML = (up.length ? `<h4>Coming up</h4>${up.map(row).join('')}` : '<p class="hint emptystate">No activations planned yet. Look up a park, then Save.</p>')
      + (past.length ? `<h4>Past</h4>${past.map(row).join('')}` : '');
  }
  async function refreshPosted() {
    if (!d.myCall()) return;
    try { posted = await d.postedAlerts(d.myCall()); fillSaved(); if (park) render(); } catch { /* offline */ }
  }
  function loadPlan(p: SavedPlan) {
    planId = p.id;
    park = { sig: p.sig, ref: p.ref, name: p.name, lat: p.lat, lon: p.lon, grid: p.grid };
    $<HTMLInputElement>('plRef').value = p.ref; $<HTMLInputElement>('plGrid').value = p.ref ? '' : p.grid;
    const t = new Date(p.start);
    $<HTMLInputElement>('plDate').value = localIso(t); $<HTMLInputElement>('plTime').value = hm(t);
    const mins = $<HTMLSelectElement>('plMins');
    if (![...mins.options].some((o) => o.value === String(p.minutes))) mins.add(new Option(p.minutes < 60 ? `${p.minutes} min` : `${p.minutes / 60} hours`, String(p.minutes)));
    mins.value = String(p.minutes);
    dlg.querySelectorAll<HTMLInputElement>('[data-plmode]').forEach((c) => { c.checked = p.modes.includes(c.dataset.plmode!); });
    $<HTMLInputElement>('plQrp').checked = !!p.qrp;
    comment = p.comment; commentEdited = true;
    fillSaved();
    render();
  }
  $('plList').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-pldel]');
    if (del) {
      const p = loadPlans().find((x) => x.id === del.dataset.pldel);
      if (p && confirm(`Delete the schedule for ${p.ref || p.grid} on ${dayHm(new Date(p.start))}?${isPosted(p) ? ' (It stays posted on the program\'s site: remove it there too.)' : ''}`)) {
        savePlans(loadPlans().filter((x) => x.id !== p.id));
        if (planId === p.id) planId = '';
        fillSaved();
      }
      return;
    }
    const row = t.closest<HTMLElement>('[data-plid]');
    const p = row && loadPlans().find((x) => x.id === row.dataset.plid);
    if (p) loadPlan(p);
  });
  $('plNew').addEventListener('click', () => {
    planId = ''; park = null; commentEdited = false;
    for (const id of ['plRef', 'plGrid']) $<HTMLInputElement>(id).value = '';
    $('plOut').innerHTML = '<p class="hint">Enter a POTA park reference (or a grid square for anywhere else) and press Look up.</p>';
    fillSaved();
    $<HTMLInputElement>('plRef').focus();
  });

  async function lookUp() {
    const ref = $<HTMLInputElement>('plRef').value.trim().toUpperCase();
    if (park && park.ref !== ref) planId = ''; // a different park: a new schedule
    const grid = $<HTMLInputElement>('plGrid').value.trim();
    commentEdited = false;
    if (ref) {
      $('plOut').innerHTML = '<p class="hint">Looking up the park…</p>';
      try {
        const p = (await d.getJson(`https://api.pota.app/park/${encodeURIComponent(ref)}`)) as { reference?: string; name?: string; latitude?: number; longitude?: number; grid6?: string; parktypeDesc?: string; locationName?: string } | null;
        if (!p?.reference || p.latitude == null || p.longitude == null) throw new Error(`${ref} wasn't found on pota.app`);
        park = { sig: 'POTA', ref: p.reference, short: p.name, name: `${p.name ?? ''}${p.parktypeDesc ? ` ${p.parktypeDesc}` : ''}`.trim(), lat: p.latitude, lon: p.longitude, grid: p.grid6 ?? latLonToGrid(p.latitude, p.longitude), where: p.locationName };
        if (setupAt) { park.lat = setupAt[0]; park.lon = setupAt[1]; park.grid = latLonToGrid(setupAt[0], setupAt[1]); park.where = `${park.where ?? ''} · your spot`.replace(/^ · /, ''); setupAt = null; }
      } catch (e) { park = null; $('plOut').innerHTML = `<p class="bad">${esc((e as Error).message)}</p>`; return; }
    } else if (grid) {
      const ll = gridToLatLon(grid);
      if (!ll) { $('plOut').innerHTML = '<p class="bad">That isn\'t a grid square.</p>'; return; }
      park = { sig: '', ref: '', name: `Grid ${grid.toUpperCase()}`, lat: ll[0], lon: ll[1], grid: grid.toUpperCase() };
    } else return;
    render();
  }

  function satRows(): string {
    if (!park || !d.hasVhf()) return '';
    let text = '';
    try { text = JSON.parse(localStorage.getItem('rigdeck.tles.v1') ?? 'null')?.text ?? ''; } catch { /* none */ }
    if (!text) return '<p class="hint">Satellites: open Sats once to get the orbits.</p>';
    if (!satMod) { void import('../sats').then((m) => { satMod = m; render(); }); return '<p class="hint">Working out satellite passes…</p>'; }
    const { FM_SATS, findPasses, parseTles, satrecOf } = satMod;
    const tles = parseTles(text);
    const from = new Date(start().getTime() - 15 * 60_000);
    const hours = (minutes() + 30) / 60;
    const passes = FM_SATS.flatMap((s) => { const t = tles.find((x) => s.match.test(x.name)); return t ? findPasses(satrecOf(t), s.name, park!.lat, park!.lon, from, hours, 15) : []; })
      .sort((a, b) => a.aos.getTime() - b.aos.getTime());
    return `<h3>Satellite passes during the activation</h3>${passes.length ? `<p>${passes.map((p) => `<b>${esc(p.sat)}</b> ${hm(p.aos)}–${hm(p.los)} (max ${p.maxEl}°)`).join(' · ')}</p>` : '<p class="hint">None above 15° in that window.</p>'}`;
  }

  /** Scheduling it with its program: these sites only take it from you signed in, so the details are ready to copy. */
  function scheduleHtml(t0: Date, mins: number): string {
    if (!park?.ref) return '';
    const site = SCHEDULE_SITES[park.sig];
    if (!site) return `<h3>Schedule it</h3><p class="hint">${esc(park.sig)} has no scheduled activations to post.</p>`;
    const end = new Date(t0.getTime() + mins * 60_000);
    const z = (t: Date) => t.toISOString().slice(0, 16).replace('T', ' ');
    const done = isPosted({ sig: park.sig, ref: park.ref, start: t0.toISOString() });
    const text = `${d.myCall() || 'MYCALL'} · ${z(t0)} to ${z(end)} UTC · ${comment || `${park.sig} ${park.ref}${park.name ? ` (${park.name})` : ''}`}`;
    return `<h3>Schedule it with ${esc(park.sig)} ${done ? '<span class="good">✓ scheduled</span>' : ''}</h3>
      <p class="hint">${esc(site.how)}. ${esc(site.label)} only takes it from you, signed in, so here are the details to copy.</p>
      <table class="sattab"><tbody>
        <tr><td>Reference</td><td class="mono">${esc(park.ref)}</td></tr>
        <tr><td>Start (UTC)</td><td class="mono">${esc(z(t0))}</td></tr>
        <tr><td>End (UTC)</td><td class="mono">${esc(z(end))}</td></tr>
        <tr><td>Modes</td><td>${esc(modes().join(', ') || '—')}</td></tr>
      </tbody></table>
      <p class="mono plschedtext" id="plSchedText">${esc(text)}</p>
      <div class="row plactions"><button type="button" class="sm" id="plSchedCopy">Copy</button><button type="button" class="sm primary" id="plSchedOpen">Open ${esc(site.label)}</button><button type="button" class="sm" id="plSchedCheck" title="Look for your posted alert">Check</button></div>`;
  }

  function render() {
    if (!park) return;
    const t0 = start();
    const mins = minutes();
    const dayStart = new Date(t0); dayStart.setHours(0, 0, 0, 0);
    const sun = sunTimes(park.lat, park.lon, dayStart);
    const pr = prop();
    const bands = pr?.bands?.length ? pr.bands : estimateBands(100, 2);
    const slots = bandOutlook(park.lat, park.lon, t0, mins, bands);
    const radio = d.radioBands();
    const best = bestBands(slots, radio);
    if (!commentEdited) comment = spotComment({ sig: park.sig || 'Portable', ref: park.ref || park.grid, name: park.ref ? (park.short ?? park.name).slice(0, 28) : '', modes: modes(), bands: best.slice(0, 3), qrp: $<HTMLInputElement>('plQrp').checked });
    const home = gridToLatLon(d.myGrid());
    const dist = home ? distanceMiles(home, [park.lat, park.lon]) : null;
    const far = dist == null ? '' : ` · ${d.km() ? `${Math.round(dist * 1.609)} km` : `${Math.round(dist)} mi`} ${Math.round(bearing(home!, [park.lat, park.lon]))}° from home`;
    const daysOut = (t0.getTime() - Date.now()) / 86_400_000;
    $('plOut').innerHTML = `
      <div class="plpark"><b>${esc(park.ref ? `${park.ref} ${park.name}` : park.name)}</b><span class="hint">${esc(park.where ?? '')} ${esc(park.grid)}${far}</span></div>
      <div class="plsun">
        <span>${icon('sun')} Sunrise <b>${hm(sun.rise)}</b></span><span>Sunset <b>${hm(sun.set)}</b></span>
        <span class="hint">Twilight ${hm(sun.dawn)} and ${hm(sun.dusk)}: the greyline helps 80 and 40 m around then.</span>
      </div>
      <h3>Bands through the activation <span class="hint">(your time; ${pr ? `solar flux ${pr.sfi}, K ${pr.k}${daysOut > 2 ? ', today\'s figures, so a rough guide that far ahead' : ''}` : 'no solar figures yet, a rough guide'})</span></h3>
      <table class="pltab"><thead><tr><th></th>${slots.map((s) => `<th>${hm(s.t)}<br><small class="hint">${s.light === 'day' ? 'day' : s.light === 'twilight' ? 'dusk/dawn' : 'night'}</small></th>`).join('')}</tr></thead>
        <tbody>${bands.map((b, i) => `<tr><td>${esc(b.band)}</td>${slots.map((s) => `<td class="${cls(s.bands[i].cond)}">${s.bands[i].cond}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p>${best.length ? `Best bands on your radio: <b>${best.map((b) => `${b} m`).join(', ')}</b>` : 'Conditions look poor on HF in that window: try the low bands, or later.'}</p>
      ${satRows()}
      <h3>Spot comment</h3>
      <div class="row"><input id="plComment" class="grow" maxlength="120" value="${esc(comment)}" /><button type="button" class="sm" id="plCopy">Copy</button></div>
      <h3>Before you go</h3>
      <ul class="plcheck">
        <li><button type="button" class="sm" id="plMap">${icon('map')} Show the park on the map</button> <span class="hint">Look at it zoomed the way you'll want it: map tiles you've looked at are kept, so the map works there without signal.</span></li>
        <li class="hint">Charge the battery, and check the park's rules and opening hours${park.ref ? ` (<a href="https://pota.app/#/park/${encodeURIComponent(park.ref)}" target="_blank" rel="noopener">${esc(park.ref)} on pota.app</a>)` : ''}.</li>
      </ul>
      ${scheduleHtml(t0, mins)}
      <div class="row plactions"><button type="button" class="sm" id="plSave">${icon('save')} ${planId ? 'Save changes' : 'Save'}</button>${park.ref ? '<button type="button" class="sm primary" id="plStart">Start this activation now</button>' : ''}</div>`;
    $<HTMLInputElement>('plComment').addEventListener('input', (e) => { comment = (e.target as HTMLInputElement).value; commentEdited = true; });
    $('plCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(comment); d.flash('Spot comment copied'); } catch { d.flash('Couldn\'t copy: select the text and copy it', true); } });
    $('plMap').addEventListener('click', () => { if (park) { d.showOnMap(park.lat, park.lon, park.ref || park.name); dlg.close(); } });
    $('plSave').addEventListener('click', () => {
      if (!park) return;
      const all = loadPlans();
      const p: SavedPlan = { id: planId || `${Date.now()}`, sig: park.sig, ref: park.ref, name: park.name, lat: park.lat, lon: park.lon, grid: park.grid, start: t0.toISOString(), minutes: mins, modes: modes(), comment, qrp: $<HTMLInputElement>('plQrp').checked };
      planId = p.id;
      savePlans([...all.filter((x) => x.id !== p.id && !(x.ref === p.ref && x.start === p.start)), p]);
      fillSaved(); render(); d.flash('Saved');
    });
    const sc = dlg.querySelector<HTMLElement>('#plSchedText');
    dlg.querySelector('#plSchedCopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(sc?.textContent ?? ''); d.flash('Copied'); } catch { d.flash('Couldn\'t copy', true); } });
    dlg.querySelector('#plSchedOpen')?.addEventListener('click', () => { const site = SCHEDULE_SITES[park?.sig ?? '']; if (site) d.openUrl(site.url); });
    dlg.querySelector('#plSchedCheck')?.addEventListener('click', async () => { await refreshPosted(); d.flash(park && isPosted({ sig: park.sig, ref: park.ref, start: t0.toISOString() }) ? 'Found it: scheduled ✓' : 'Not showing yet (it can take a few minutes to appear)'); });
    dlg.querySelector('#plStart')?.addEventListener('click', () => { if (park) { d.startActivation(park.sig, park.ref); dlg.close(); } });
  }

  $('plLook').addEventListener('click', () => void lookUp());
  for (const id of ['plRef', 'plGrid']) $(id).addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void lookUp(); } });
  for (const id of ['plDate', 'plTime', 'plMins', 'plQrp']) $(id).addEventListener('change', render);
  dlg.querySelectorAll('[data-plmode]').forEach((c) => c.addEventListener('change', render));

  return {
    open(ref?: string, at?: [number, number]) {
      setupAt = at ?? null;
      const now = new Date(); now.setMinutes(0, 0, 0); now.setHours(now.getHours() + 1);
      if (!$<HTMLInputElement>('plDate').value) { $<HTMLInputElement>('plDate').value = localIso(now); $<HTMLInputElement>('plTime').value = hm(now); }
      fillSaved();
      dlg.showModal();
      void refreshPosted();
      if (ref) {
        // Open its saved schedule if there is one coming up, otherwise start a new one.
        const p = loadPlans().filter((x) => x.ref === ref && Date.parse(x.start) > Date.now() - 6 * 3600_000).sort((a, b) => a.start.localeCompare(b.start))[0];
        if (p && !at) { loadPlan(p); return; }
        planId = ''; $<HTMLInputElement>('plRef').value = ref; void lookUp();
      } else if (park) render();
    },
  };
}
