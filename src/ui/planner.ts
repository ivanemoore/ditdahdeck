// Schedules window: your planned activations in a list (coming up first), for any program, with the activations of
// Active trips among them. For each: where you'll set up (the reference's point, GPS, or a grid you type), sun times
// there, the bands likely to be open through it, satellite passes, frequencies and a spot comment, and scheduling it:
// posted from here through Spothole where you have a key, and the program's own site a click away with the details.
import { bearing, distanceMiles, gridToLatLon, latLonToGrid } from '../geo';
import { bandOutlook, bestBands, loadPlans, savePlans, scheduleEntries, spotComment, sunTimes, type SavedPlan } from '../plan';
import { alertForwarding, knownForwarding, parseFreqs, postAlert, scheduleLine, sitesFor, upstreamFor, type ScheduleItem } from '../schedule';
import type * as L from 'leaflet';
import { Lf, loadLeaflet } from '../leafletlazy';
import { addBasemap } from '../basemap';
import { lookupRef, normGrid, type NearbyRef } from '../spots/refs';
import { PROGRAMS, SPOT_ONLY_PROGRAMS } from '../spots/spots';
import { loadTrips } from '../trip';
import { forecastUrl, hoursFor, inForecast, summarize, WEATHER_CREDIT, FORECAST_DAYS } from '../weather';
import { estimateBands, type Cond, type Propagation } from '../solar';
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
  startActivation: (acts: { sig: string; ref: string }[]) => void;
  flash: (msg: string, bad?: boolean) => void;
  myCall: () => string;
  /** Your alerts already posted (sig|ref|yyyy-mm-dd), from Spothole. */
  postedAlerts: (call: string) => Promise<Set<string>>;
  openUrl: (url: string) => void;
  spotholeKey: () => string;
  /** Where the device is (GPS / location services), or null. */
  locate: () => Promise<{ lat: number; lon: number; accuracy: number } | null>;
  openTrip: (id: string) => void;
  /** References of these programs within about 10 km of a point (Spothole, or saved for offline). */
  nearby: (lat: number, lon: number, programs: string[]) => Promise<NearbyRef[]>;
  /** A program's colour (the same as in the spot list). */
  sigColor?: (sig: string) => string;
  /** Save the map around places for use without signal (OpenFreeMap). */
  saveOffline?: (name: string, places: { lat: number; lon: number }[], until: Date) => void;
  /** A custom raster tile address from Settings, or '' for the default map. */
  tileUrl: () => string;
}
const SCHED_PROGRAMS = PROGRAMS.filter((p) => !SPOT_ONLY_PROGRAMS.includes(p));
const EXAMPLE: Record<string, string> = { POTA: 'US-1234', SOTA: 'W7A/CN-001', WWFF: 'KFF-1234', LLOTA: 'US-0001', HOTA: 'US-AZ-001', WWBOTA: 'B/G-0001', GMA: 'W7/AZ-001', HEMA: 'VK3/HVI-001', Tiles: 'DM43gl' };

interface Park { sig: string; ref: string; name: string; short?: string; lat: number; lon: number; grid: string; where?: string; refLl?: [number, number]; refGrid?: string }

export function initPlanner(d: PlannerDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgPlan';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('flag')} Schedules</h2><button type="button" class="sm" id="plNew" title="Plan a new activation">New</button><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="plbody">
    <div class="pllist" id="plList"></div>
    <div class="plmain">
    <div class="plsetup">
    <div class="plsech">${icon('pin')} Where</div>
    <div class="plform">
      <label>Program <select id="plSig">${SCHED_PROGRAMS.map((p) => `<option>${p}</option>`).join('')}<option value="">None (just a place)</option></select></label>
      <label class="plrefl">Reference <input id="plRef" class="mono" placeholder="US-1234" autocapitalize="characters" size="13" /></label>
      <button type="button" class="sm" id="plLook">Look up</button>
      <button type="button" class="sm" id="plPickMap" title="Click a place on a map and pick from the references near it">${icon('map')} Pick on map</button>
    </div>
    <div class="plpick" id="plPick" hidden>
      <p class="hint">Click where you'll set up (drag the map and zoom to find it). The references within about 10 km show on
        the map and in the list: tick the ones you want to activate there, then press <b>Use these</b>.</p>
      <div class="plpickgrid">
        <div class="plpickmap" id="plPickMapBox"></div>
        <div class="plpicklist">
          <div class="row"><button type="button" class="sm" id="plPickGps">${icon('pin')} My location</button><span class="spacer"></span><button type="button" class="sm" id="plPickClose">Cancel</button></div>
          <div id="plPickRefs" class="plpickrefs"><p class="hint">Nothing picked yet.</p></div>
          <div class="row"><span class="hint" id="plPickNote"></span><span class="spacer"></span><button type="button" class="sm primary" id="plPickUse" disabled>Use these</button></div>
        </div>
      </div>
    </div>
    <div class="plform">
      <label>Grid <input id="plGrid" class="mono" placeholder="e.g. DM43gl" size="8" title="Where you'll set up: sun times, distance and the scheduled activation use it" /></label>
      <button type="button" class="sm" id="plGridRef" title="Use the reference's own point">From reference</button>
      <button type="button" class="sm" id="plGridGps" title="Use where this device is now">From GPS</button>
      <span class="hint" id="plGridNote"></span>
    </div>
    <div class="plsech">${icon('calendar')} When</div>
    <div class="plform" id="plWhen">
      <label>Date <input id="plDate" type="date" /></label>
      <label>Start <input id="plTime" type="time" /></label>
      <label>For <select id="plMins"><option value="30">30 min</option><option value="60">1 hour</option><option value="90">1½ hours</option><option value="120" selected>2 hours</option><option value="180">3 hours</option><option value="240">4 hours</option></select></label>
      <span class="hint" id="plUtc"></span>
    </div>
    <div class="plsech">${icon('antenna')} On the air</div>
    <div class="plform">
      <label>Frequency <input id="plFreqs" class="mono" placeholder="e.g. 14.285 7.185" size="18" title="MHz or kHz; more than one with spaces or commas (optional)" /></label>
      <span class="hint">Modes</span>${['SSB', 'CW', 'FT8', 'FT4', 'FM'].map((m) => `<label><span><input type="checkbox" data-plmode="${m}" ${m === 'SSB' || m === 'CW' ? 'checked' : ''}/> ${m}</span></label>`).join('')}
      <label><span><input type="checkbox" id="plQrp" /> QRP</span></label>
    </div>
    </div>
    <p class="hint pltripnote" id="plTripNote" hidden></p>
    <div id="plOut" class="plout"><p class="hint">Pick the program, type the reference and press Look up (or pick None and type a grid).</p></div>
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
  // The schedule open, as listed (a trip's activation has its trip set).
  let cur: SavedPlan | null = null;
  let gridFrom: 'ref' | 'gps' | 'typed' = 'ref';
  let also: { sig: string; ref: string }[] = [];
  // Extra references picked on the map, kept through the next look-up of the first one.
  let pendingAlso: { sig: string; ref: string }[] | null = null;
  let posting = false;
  // Where you'll set up, when that isn't the reference's own point (moved in the trip planner).
  let setupAt: [number, number] | null = null;
  // Orbit maths loads only for radios with 2 m / 70 cm.
  let satMod: typeof import('../sats') | null = null;

  const modes = () => [...dlg.querySelectorAll<HTMLInputElement>('[data-plmode]')].filter((c) => c.checked).map((c) => c.dataset.plmode!);
  const sig = () => $<HTMLSelectElement>('plSig').value;
  const freqs = () => $<HTMLInputElement>('plFreqs').value.trim();
  const entries = () => scheduleEntries(loadPlans(), loadTrips());
  const allRefs = (p: { sig: string; ref: string; also?: { sig: string; ref: string }[] }) => [{ sig: p.sig, ref: p.ref }, ...(p.also ?? [])].filter((r) => r.sig && r.ref);
  const refLabel = (p: { sig: string; ref: string; also?: { sig: string; ref: string }[]; grid: string }) => allRefs(p).map((r) => r.ref).join(' + ') || p.grid;
  const start = () => { const v = `${$<HTMLInputElement>('plDate').value}T${$<HTMLInputElement>('plTime').value || '09:00'}`; const t = new Date(v); return Number.isNaN(t.getTime()) ? new Date() : t; };
  const minutes = () => Number($<HTMLSelectElement>('plMins').value) || 120;
  const prop = (): Propagation | null => { try { return JSON.parse(localStorage.getItem('ditdahdeck.prop.v1') ?? 'null'); } catch { return null; } };

  const color = (sig: string) => (sig && d.sigColor?.(sig)) || 'var(--accent)';
  const dayHm = (t: Date) => `${t.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ${hm(t)}`;
  const isPosted = (p: { sig: string; ref: string; start: string; also?: { sig: string; ref: string }[]; postedAt?: string }) => !!p.postedAt || allRefs(p).some((r) => posted.has(`${r.sig}|${r.ref}|${p.start.slice(0, 10)}`));
  /** The list of schedules: coming up first (soonest at the top), then past ones. */
  function fillSaved() {
    const all = entries();
    const now = Date.now() - 6 * 3600_000;
    const up = all.filter((p) => Date.parse(p.start) >= now).sort((a, b) => a.start.localeCompare(b.start));
    const past = all.filter((p) => Date.parse(p.start) < now).sort((a, b) => b.start.localeCompare(a.start));
    const row = (p: SavedPlan) => {
      const t = new Date(p.start);
      const isPast = Date.parse(p.start) < now;
      const mark = isPosted(p) ? '<span class="plstate ok" title="Scheduled with the program (or Spothole)">✓ Scheduled</span>'
        : p.ref && !isPast ? '<span class="plstate todo" title="Not scheduled with the program yet">Not posted</span>' : '';
      return `<div class="plitem ${p.id === planId ? 'on' : ''} ${isPast ? 'past' : ''}" data-plid="${esc(p.id)}" style="--c:${color(p.sig)}">
        <span class="pldate"><small>${esc(t.toLocaleDateString(undefined, { month: 'short' }))}</small><b>${t.getDate()}</b><small>${esc(t.toLocaleDateString(undefined, { weekday: 'short' }))}</small></span>
        <span class="plitembody">
          <span class="plitemtop">${p.sig ? `<span class="plsig">${esc(p.sig)}</span>` : ''}<b class="mono">${esc(refLabel(p))}</b><span class="hint">${esc(hm(t))}</span></span>
          <span class="plitemname">${esc(p.name)}</span>
          ${p.trip || mark ? `<span class="plitemfoot">${mark}${p.trip ? `<span class="pltrip" title="From the Active trip “${esc(p.trip.name)}”">${icon('route')} ${esc(p.trip.name)}</span>` : ''}</span>` : ''}
        </span>
        ${p.trip ? '<span></span>' : `<button type="button" class="mini pldel" data-pldel="${esc(p.id)}" aria-label="Delete" title="Delete this schedule">✕</button>`}</div>`;
    };
    $('plList').innerHTML = (up.length ? `<h4>Coming up</h4>${up.map(row).join('')}` : '<p class="hint emptystate">No activations planned yet. Look up a reference, then Save; or mark a trip Active in Trips.</p>')
      + (past.length ? `<h4>Past</h4>${past.map(row).join('')}` : '');
  }
  async function refreshPosted() {
    if (!d.myCall()) return;
    try { posted = await d.postedAlerts(d.myCall()); fillSaved(); if (park) render(); } catch { /* offline */ }
  }
  function loadPlan(p: SavedPlan) {
    planId = p.id; cur = p;
    park = { sig: p.sig, ref: p.ref, name: p.name, lat: p.lat, lon: p.lon, grid: p.grid };
    also = p.also ?? [];
    gridFrom = p.gridFrom ?? 'ref';
    $<HTMLSelectElement>('plSig').value = p.sig; $<HTMLInputElement>('plRef').value = p.ref;
    $<HTMLInputElement>('plGrid').value = p.grid;
    const t = new Date(p.start);
    $<HTMLInputElement>('plDate').value = localIso(t); $<HTMLInputElement>('plTime').value = hm(t);
    const mins = $<HTMLSelectElement>('plMins');
    if (![...mins.options].some((o) => o.value === String(p.minutes))) mins.add(new Option(p.minutes < 60 ? `${p.minutes} min` : `${Math.round(p.minutes / 6) / 10} hours`, String(p.minutes)));
    mins.value = String(p.minutes);
    $<HTMLInputElement>('plFreqs').value = p.freqs ?? '';
    dlg.querySelectorAll<HTMLInputElement>('[data-plmode]').forEach((c) => { c.checked = p.modes.includes(c.dataset.plmode!); });
    $<HTMLInputElement>('plQrp').checked = !!p.qrp;
    comment = p.comment; commentEdited = !!p.comment;
    syncForm();
    fillSaved();
    render();
    // Fill in the reference's own point (for From reference) without moving a spot you set.
    if (p.ref && p.sig) void lookupRef(p.sig, p.ref).then((r) => { if (park && park.ref === p.ref && r.status === 'found') { park.refLl = r.lat != null && r.lon != null ? [r.lat, r.lon] : undefined; park.refGrid = r.grid; park.short ??= r.name; } });
  }
  /** Which fields can change: a trip's activation keeps the trip's references and times. */
  function syncForm() {
    const fromTrip = !!cur?.trip;
    for (const id of ['plSig', 'plRef', 'plLook', 'plDate', 'plTime', 'plMins']) $<HTMLInputElement>(id).disabled = fromTrip;
    $<HTMLInputElement>('plRef').placeholder = EXAMPLE[sig()] ?? 'reference';
    dlg.querySelector<HTMLElement>('.plrefl')!.hidden = !sig();
    $('plLook').hidden = !sig();
    const note = $('plTripNote');
    note.hidden = !fromTrip;
    if (fromTrip) note.innerHTML = `From the Active trip <b>${esc(cur!.trip!.name)}</b>: its references and times come from the trip. <button type="button" class="sm" id="plOpenTrip">Open the trip</button>`;
    $('plGridNote').textContent = !park ? '' : gridFrom === 'gps' ? 'from GPS' : gridFrom === 'typed' ? 'your spot' : park.ref ? 'from the reference' : '';
    const t0 = start();
    $('plUtc').textContent = `${t0.toISOString().slice(11, 16)} UTC${t0.toISOString().slice(0, 10) !== localIso(t0) ? ` on ${t0.toISOString().slice(5, 10)}` : ''}`;
  }
  $('plList').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-pldel]');
    if (del) {
      const p = entries().find((x) => x.id === del.dataset.pldel);
      if (p && confirm(`Delete the schedule for ${p.ref || p.grid} on ${dayHm(new Date(p.start))}?${isPosted(p) ? ' (It stays posted on the program\'s site: remove it there too.)' : ''}`)) {
        savePlans(loadPlans().filter((x) => x.id !== p.id));
        if (planId === p.id) { cur = null; park = null; $('plOut').innerHTML = ''; }
        if (planId === p.id) planId = '';
        fillSaved();
      }
      return;
    }
    const row = t.closest<HTMLElement>('[data-plid]');
    const p = row && entries().find((x) => x.id === row.dataset.plid);
    if (p) loadPlan(p);
  });
  $('plNew').addEventListener('click', () => {
    planId = ''; park = null; cur = null; also = []; gridFrom = 'ref'; commentEdited = false;
    for (const id of ['plRef', 'plGrid', 'plFreqs']) $<HTMLInputElement>(id).value = '';
    $('plOut').innerHTML = '<p class="hint">Pick the program, type the reference and press Look up (or pick None and type a grid).</p>';
    syncForm(); fillSaved();
    $<HTMLInputElement>('plRef').focus();
  });

  async function lookUp() {
    const pr = sig();
    const ref = $<HTMLInputElement>('plRef').value.trim().toUpperCase();
    const grid = $<HTMLInputElement>('plGrid').value.trim();
    if (!cur || cur.ref !== ref || cur.sig !== pr) { planId = ''; cur = null; also = pendingAlso ?? []; } // a different reference: a new schedule
    pendingAlso = null;
    commentEdited = false;
    if (pr && ref) {
      $('plOut').innerHTML = `<p class="hint">Looking up ${esc(pr)} ${esc(ref)}…</p>`;
      try {
        if (pr === 'POTA') {
          // pota.app has the park type and state; Spothole is the fallback.
          const p = (await d.getJson(`https://api.pota.app/park/${encodeURIComponent(ref)}`).catch(() => null)) as { reference?: string; name?: string; latitude?: number; longitude?: number; grid6?: string; parktypeDesc?: string; locationName?: string } | null;
          if (p?.reference && p.latitude != null && p.longitude != null) park = { sig: 'POTA', ref: p.reference, short: p.name, name: `${p.name ?? ''}${p.parktypeDesc ? ` ${p.parktypeDesc}` : ''}`.trim(), lat: p.latitude, lon: p.longitude, grid: p.grid6 ?? latLonToGrid(p.latitude, p.longitude), where: p.locationName };
          else park = null;
        } else park = null;
        if (!park) {
          const r = await lookupRef(pr, ref);
          if (r.status !== 'found') throw new Error(r.message ?? `${ref} wasn't found`);
          const ll: [number, number] | null = r.lat != null && r.lon != null ? [r.lat, r.lon] : r.grid ? gridToLatLon(r.grid) : null;
          if (!ll) throw new Error(`${pr} ${ref} has no location to plan with: type the grid you'll be in`);
          park = { sig: pr, ref, short: r.name, name: r.name ?? '', lat: ll[0], lon: ll[1], grid: r.grid ? normGrid(r.grid) : latLonToGrid(ll[0], ll[1]) };
        }
        park.refLl = [park.lat, park.lon]; park.refGrid = park.grid;
        gridFrom = 'ref';
        if (setupAt) { park.lat = setupAt[0]; park.lon = setupAt[1]; park.grid = latLonToGrid(setupAt[0], setupAt[1]); gridFrom = 'typed'; setupAt = null; }
        $<HTMLInputElement>('plGrid').value = park.grid;
      } catch (e) { park = null; $('plOut').innerHTML = `<p class="bad">${esc((e as Error).message)}</p>`; return; }
    } else if (grid) {
      const ll = gridToLatLon(grid);
      if (!ll) { $('plOut').innerHTML = '<p class="bad">That isn\'t a grid square.</p>'; return; }
      park = { sig: '', ref: '', name: `Grid ${normGrid(grid)}`, lat: ll[0], lon: ll[1], grid: normGrid(grid) };
      gridFrom = 'typed';
    } else { $('plOut').innerHTML = `<p class="hint">${pr ? `Type the ${esc(pr)} reference.` : 'Type the grid square.'}</p>`; return; }
    syncForm();
    render();
  }

  /** Where you'll set up: the grid you type (a spot within the area), GPS, or back to the reference's point. */
  function setGrid(g: string, from: 'gps' | 'typed' | 'ref', ll?: [number, number]) {
    const pos = ll ?? gridToLatLon(g);
    if (!pos) { d.flash('That isn\'t a grid square', true); return; }
    if (!park) { void lookUp(); return; }
    park.lat = pos[0]; park.lon = pos[1]; park.grid = from === 'ref' ? (park.refGrid ?? normGrid(g)) : normGrid(g);
    gridFrom = from;
    $<HTMLInputElement>('plGrid').value = park.grid;
    syncForm(); render();
  }
  $('plGrid').addEventListener('change', () => {
    const g = $<HTMLInputElement>('plGrid').value.trim();
    if (!g) return;
    if (park) setGrid(g, 'typed'); else if (!sig()) void lookUp();
  });
  $('plGridRef').addEventListener('click', async () => {
    if (!park?.ref) { d.flash('Look up the reference first', true); return; }
    if (!park.refLl) { const r = await lookupRef(park.sig, park.ref); if (r.status === 'found' && r.lat != null && r.lon != null) { park.refLl = [r.lat, r.lon]; park.refGrid = r.grid ? normGrid(r.grid) : latLonToGrid(r.lat, r.lon); } }
    if (!park.refLl) { d.flash('Couldn\'t get the reference\'s point (offline?)', true); return; }
    setGrid(park.refGrid ?? latLonToGrid(...park.refLl), 'ref', park.refLl);
  });
  $('plGridGps').addEventListener('click', async () => {
    $('plGridNote').textContent = 'Finding where you are…';
    const at = await d.locate();
    if (!at) { syncForm(); d.flash('Couldn\'t get your location', true); return; }
    const g = latLonToGrid(at.lat, at.lon);
    if (!park) { park = { sig: '', ref: '', name: `Grid ${g}`, lat: at.lat, lon: at.lon, grid: g }; $<HTMLInputElement>('plGrid').value = g; gridFrom = 'gps'; syncForm(); render(); return; }
    setGrid(g, 'gps', [at.lat, at.lon]);
    if (at.accuracy > 2000) d.flash(`Location is only good to about ${Math.round(at.accuracy / 1000)} km`);
  });

  // ---- Pick on map: click a place, see the references near it, tick the ones to activate. ----
  let pickMap: L.Map | null = null, pickLayer: L.LayerGroup | null = null;
  let pickAt: [number, number] | null = null, pickRefs: NearbyRef[] = [];
  const pickOn = new Set<string>();
  const pkey = (r: { sig: string; ref: string }) => `${r.sig}|${r.ref}`;
  const distTxt = (m: number) => (d.km() ? (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`) : m < 1609 ? `${Math.round(m * 3.281)} ft` : `${(m / 1609.344).toFixed(1)} mi`);
  function drawPick() {
    if (!pickLayer) return;
    pickLayer.clearLayers();
    if (pickAt) Lf().circleMarker(pickAt, { radius: 7, color: '#fff', weight: 2, fillColor: '#f5b83d', fillOpacity: 1 }).addTo(pickLayer).bindTooltip('You');
    for (const r of pickRefs) {
      if (r.lat == null || r.lon == null || r.sig === 'Tiles') continue;
      const on = pickOn.has(pkey(r));
      Lf().circleMarker([r.lat, r.lon], { radius: on ? 8 : 6, color: on ? '#3ddc97' : '#6f9ae0', weight: 2, fillOpacity: on ? 0.8 : 0.4 })
        .addTo(pickLayer).bindTooltip(`${r.sig} ${r.ref} ${r.name}`).on('click', (e) => { Lf().DomEvent.stopPropagation(e); togglePick(pkey(r)); });
    }
    const box = $('plPickRefs');
    if (!pickAt) { box.innerHTML = '<p class="hint">Nothing picked yet.</p>'; }
    else if (!pickRefs.length) box.innerHTML = '<p class="hint">No references within about 10 km of there.</p>';
    else box.innerHTML = pickRefs.map((r) => `<label class="plpickrow${r.likely ? '' : ' dim'}"><input type="checkbox" data-pk="${esc(pkey(r))}" ${pickOn.has(pkey(r)) ? 'checked' : ''}/>
        <span class="pill">${esc(r.sig)}</span> <b class="mono">${esc(r.ref)}</b> ${esc(r.name)}
        <span class="hint">${r.sig === 'Tiles' ? '' : distTxt(r.distM)}${r.likely ? '' : ` · ${esc(r.note || 'may be too far to count')}`}</span></label>`).join('');
    const n = pickOn.size;
    ($('plPickUse') as HTMLButtonElement).disabled = !n;
    $('plPickNote').textContent = n ? `${n} ticked` : '';
  }
  function togglePick(k: string) { if (pickOn.has(k)) pickOn.delete(k); else pickOn.add(k); drawPick(); }
  async function pickPlace(lat: number, lon: number) {
    pickAt = [lat, lon]; pickRefs = []; pickOn.clear();
    $('plPickRefs').innerHTML = '<p class="hint">Finding references near there…</p>';
    drawPick();
    try { pickRefs = await d.nearby(lat, lon, SCHED_PROGRAMS); }
    catch (e) { $('plPickRefs').innerHTML = `<p class="bad">Couldn't get references: ${esc((e as Error).message)}</p>`; return; }
    if (pickAt[0] !== lat || pickAt[1] !== lon) return; // clicked somewhere else meanwhile
    drawPick();
  }
  async function openPick() {
    $('plPick').hidden = false;
    await loadLeaflet();
    const at: [number, number] | null = park ? [park.lat, park.lon] : gridToLatLon(d.myGrid());
    if (!pickMap) {
      pickMap = Lf().map($('plPickMapBox'), { zoomControl: true }).setView(at ?? [39, -98], at ? 11 : 4);
      addBasemap(pickMap, d.tileUrl(), 17);
      pickLayer = Lf().layerGroup().addTo(pickMap);
      pickMap.on('click', (e: L.LeafletMouseEvent) => void pickPlace(e.latlng.lat, e.latlng.lng));
    } else if (at && !pickAt) pickMap.setView(at, 11);
    setTimeout(() => pickMap?.invalidateSize(), 50);
  }
  $('plPickMap').addEventListener('click', () => { if ($('plPick').hidden) void openPick(); else $('plPick').hidden = true; });
  $('plPickClose').addEventListener('click', () => { $('plPick').hidden = true; });
  $('plPickRefs').addEventListener('change', (e) => { const c = (e.target as HTMLElement).closest<HTMLInputElement>('[data-pk]'); if (c) togglePick(c.dataset.pk!); });
  $('plPickGps').addEventListener('click', async () => {
    const at = await d.locate();
    if (!at) { d.flash('Couldn\'t get your location', true); return; }
    pickMap?.setView([at.lat, at.lon], 12);
    void pickPlace(at.lat, at.lon);
  });
  $('plPickUse').addEventListener('click', () => {
    // The ticked references, in list order: the first is the schedule's own, the rest go along with it.
    const chosen = pickRefs.filter((r) => pickOn.has(pkey(r)));
    if (!chosen.length || !pickAt) return;
    const [first, ...rest] = chosen;
    $<HTMLSelectElement>('plSig').value = first.sig;
    $<HTMLInputElement>('plRef').value = first.ref;
    pendingAlso = rest.map((r) => ({ sig: r.sig, ref: r.ref }));
    setupAt = pickAt;
    planId = ''; cur = null;
    $('plPick').hidden = true;
    syncForm();
    void lookUp();
  });

  function satRows(): string {
    if (!park || !d.hasVhf()) return '';
    let text = '';
    try { text = JSON.parse(localStorage.getItem('ditdahdeck.tles.v1') ?? 'null')?.text ?? ''; } catch { /* none */ }
    if (!text) return '<p class="hint">Satellites: open Sats once to get the orbits.</p>';
    if (!satMod) { void import('../sats').then((m) => { satMod = m; render(); }); return '<p class="hint">Working out satellite passes…</p>'; }
    const { FM_SATS, findPasses, parseTles, satrecOf } = satMod;
    const tles = parseTles(text);
    const from = new Date(start().getTime() - 15 * 60_000);
    const hours = (minutes() + 30) / 60;
    const passes = FM_SATS.flatMap((s) => { const t = tles.find((x) => s.match.test(x.name)); return t ? findPasses(satrecOf(t), s.name, park!.lat, park!.lon, from, hours, 15) : []; })
      .sort((a, b) => a.aos.getTime() - b.aos.getTime());
    return `<h3>${icon('sat')} Satellite passes during the activation</h3>${passes.length ? `<p>${passes.map((p) => `<b>${esc(p.sat)}</b> ${hm(p.aos)}–${hm(p.los)} (max ${p.maxEl}°)`).join(' · ')}</p>` : '<p class="hint">None above 15° in that window.</p>'}`;
  }

  /** What posting does for these programs: Spothole's list always; the program's own site where Spothole forwards it. */
  function fwdText(it: ScheduleItem): string {
    const sigs = [...new Set(it.refs.map((r) => r.sig))];
    const up = upstreamFor(knownForwarding(), sigs);
    const rest = sigs.filter((x) => !up.includes(x));
    return `Posts it to Spothole's list of upcoming activations, which hunters and their apps see${up.length ? `, and Spothole sends it on to ${esc(up.join(' and '))}` : ''}.`
      + (rest.length ? ` Spothole doesn't pass scheduled activations on to ${esc(rest.join(' or '))}'s own site yet, so add it there too.` : '');
  }
  /** The schedule as it would be posted. */
  function item(t0: Date, mins: number): ScheduleItem {
    // The made-up spot comment repeats the references and modes, so only a comment you wrote goes with it.
    return { call: d.myCall(), refs: park ? allRefs({ sig: park.sig, ref: park.ref, also }) : [], start: t0, end: new Date(t0.getTime() + mins * 60_000), freqs: freqs(), modes: modes(), comment: commentEdited ? comment : '', grid: park?.grid, lat: park?.lat, lon: park?.lon };
  }
  /** Scheduling it: posted from here through Spothole (with a key), and each program's own site with the details. */
  function scheduleHtml(t0: Date, mins: number): string {
    if (!park?.ref) return '';
    const it = item(t0, mins);
    const done = isPosted({ sig: park.sig, ref: park.ref, start: t0.toISOString(), also, postedAt: cur?.postedAt });
    const z = (t: Date) => t.toISOString().slice(0, 16).replace('T', ' ');
    const sites = [...new Map(it.refs.flatMap((r) => sitesFor(r.sig, r.ref).map((x) => [x.label, { site: x, sig: r.sig }] as const))).values()];
    const key = d.spotholeKey();
    const over = it.end.getTime() < Date.now();
    return `<h3>${icon('schedule')} Schedule it ${done ? '<span class="plstate ok">✓ Scheduled</span>' : ''}</h3>
      <div class="plpost">
        <button type="button" class="sm primary" id="plPost" ${!key || over || posting ? 'disabled' : ''}>${posting ? 'Posting…' : done ? 'Post again' : 'Post it'}</button>
        <span class="hint">${!key ? 'Posting from here needs a Spothole API key (Settings → Accounts → Spotting services). Until then, use the program\'s own site below.'
          : over ? 'This one is already over.'
          : fwdText(it)}</span>
      </div>
      <table class="sattab"><tbody>
        <tr><td>Reference${it.refs.length > 1 ? 's' : ''}</td><td class="mono">${esc(it.refs.map((r) => `${r.sig} ${r.ref}`).join(', '))}</td></tr>
        <tr><td>Start (UTC)</td><td class="mono">${esc(z(it.start))}</td></tr>
        <tr><td>End (UTC)</td><td class="mono">${esc(z(it.end))}</td></tr>
        <tr><td>Frequencies</td><td class="mono">${esc(parseFreqs(freqs()).map((f) => `${Number(f.toFixed(4))} MHz`).join(', ') || '—')}</td></tr>
        <tr><td>Modes</td><td>${esc(modes().join(', ') || '—')}</td></tr>
        <tr><td>Grid</td><td class="mono">${esc(park.grid)}</td></tr>
      </tbody></table>
      <p class="mono plschedtext" id="plSchedText">${esc(scheduleLine(it))}</p>
      <div class="row plactions"><button type="button" class="sm" id="plSchedCopy">Copy</button>
        ${sites.map((x) => `<button type="button" class="sm" data-plsite="${esc(x.site.url)}" title="${esc(x.site.how)}">Open ${esc(x.site.label)}</button>`).join('')}
        <button type="button" class="sm" id="plSchedCheck" title="Look for it on Spothole's list of upcoming activations">Check</button></div>
      ${sites.length ? `<p class="hint">${sites.map((x) => esc(x.site.how)).join('. ')}. Those sites only take it from you, signed in there.</p>` : `<p class="hint">${esc(park.sig)} has no site of its own for scheduled activations that DitDahDeck knows of.</p>`}`;
  }

  // A field that changes as you click a button (typing a frequency, then Post) would redraw the button under the
  // pointer and lose the click: redraw once the click is done.
  let ptrDown = false, pendingRender = false;
  dlg.addEventListener('pointerdown', () => { ptrDown = true; });
  window.addEventListener('pointerup', () => { ptrDown = false; if (pendingRender) { pendingRender = false; setTimeout(renderNow, 0); } });
  window.addEventListener('pointercancel', () => { ptrDown = false; });
  // ---- Weather for the activation (weather.ts, Open-Meteo): fetched once an hour per place ----
  const wxCache = new Map<string, { at: number; json: unknown }>();
  let wxSeq = 0;
  async function fillWeather(lat: number, lon: number, t0: Date, mins: number) {
    const box = document.getElementById('plWx');
    if (!box) return;
    const seq = ++wxSeq, metric = d.km();
    if (!inForecast(t0.getTime())) {
      box.innerHTML = t0.getTime() < Date.now() ? '' : `<span class="hint">${icon('sun')} The weather forecast shows here from ${FORECAST_DAYS} days before.</span>`;
      return;
    }
    const key = `${lat.toFixed(2)},${lon.toFixed(2)},${metric}`;
    let hit = wxCache.get(key);
    if (!hit || Date.now() - hit.at > 3600_000) {
      box.innerHTML = '<span class="hint">Getting the weather forecast…</span>';
      try { hit = { at: Date.now(), json: await d.getJson(forecastUrl(lat, lon, metric)) }; wxCache.set(key, hit); }
      catch { if (seq === wxSeq) box.innerHTML = '<span class="hint">No weather forecast (no connection?)</span>'; return; }
    }
    if (seq !== wxSeq || !document.getElementById('plWx')) return;
    const s = summarize(hoursFor(hit.json, t0.getTime(), mins), metric);
    if (!s) { box.innerHTML = ''; return; }
    const step = Math.max(1, Math.ceil(s.hours.length / 8));
    box.innerHTML = `<h3>${icon('sun')} Weather <span class="hint">${esc(s.line)}</span></h3>
      ${s.warnings.length ? `<ul class="plwarn">${s.warnings.map((w) => `<li class="wx-${w.kind}">${w.kind === 'storm' ? '⚡ ' : ''}${esc(w.text)}</li>`).join('')}</ul>` : ''}
      <table class="pltab plwxtab"><thead><tr><th></th>${s.hours.filter((_, i) => i % step === 0).map((h) => `<th>${hm(new Date(h.t))}</th>`).join('')}</tr></thead><tbody>
        <tr><td>${metric ? '°C' : '°F'}</td>${s.hours.filter((_, i) => i % step === 0).map((h) => `<td>${Math.round(h.temp)}</td>`).join('')}</tr>
        <tr><td>Wind</td>${s.hours.filter((_, i) => i % step === 0).map((h) => `<td>${Math.round(h.wind)}${h.gust > h.wind + 5 ? `<small class="hint">/${Math.round(h.gust)}</small>` : ''}</td>`).join('')}</tr>
        <tr><td>Rain</td>${s.hours.filter((_, i) => i % step === 0).map((h) => `<td>${Math.round(h.rain)}%</td>`).join('')}</tr>
      </tbody></table>
      <p class="hint">Wind in ${metric ? 'km/h' : 'mph'} (/gusts). <a href="${WEATHER_CREDIT.url}" target="_blank" rel="noopener">${esc(WEATHER_CREDIT.text)}</a>.</p>`;
  }
  function render() {
    if (ptrDown) { pendingRender = true; return; }
    renderNow();
  }
  function renderNow() {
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
    if (!commentEdited) comment = spotComment({ sig: park.sig || 'Portable', ref: refLabel({ sig: park.sig, ref: park.ref, also, grid: park.grid }), name: park.ref ? (park.short ?? park.name).slice(0, 28) : '', modes: modes(), bands: best.slice(0, 3), qrp: $<HTMLInputElement>('plQrp').checked });
    const fp = $<HTMLInputElement>('plFreqs');
    fp.placeholder = best.length ? `e.g. ${suggestFreqs(best, modes())}` : 'e.g. 14.285 7.185';
    syncForm();
    const home = gridToLatLon(d.myGrid());
    const dist = home ? distanceMiles(home, [park.lat, park.lon]) : null;
    const far = dist == null ? '' : ` · ${d.km() ? `${Math.round(dist * 1.609)} km` : `${Math.round(dist)} mi`} ${Math.round(bearing(home!, [park.lat, park.lon]))}° from home`;
    const daysOut = (t0.getTime() - Date.now()) / 86_400_000;
    $('plOut').innerHTML = `
      <div class="plhero" style="--c:${color(park.sig)}">
        <div class="plherotop">${allRefs({ sig: park.sig, ref: park.ref, also }).map((r) => `<span class="plsig" style="--c:${color(r.sig)}">${esc(r.sig)}</span><b class="mono">${esc(r.ref)}</b>`).join(' ')}</div>
        <div class="plheroname">${esc(park.name || park.grid)}</div>
        <div class="plchips">
          ${park.where ? `<span class="plchip">${icon('pin')} ${esc(park.where)}</span>` : ''}
          <span class="plchip mono">${esc(park.grid)}</span>
          ${far ? `<span class="plchip">${icon('route')} ${esc(far.replace(/^ · /, ''))}</span>` : ''}
          <span class="plchip">${icon('calendar')} ${esc(dayHm(t0))}, ${mins < 60 ? `${mins} min` : `${Math.round(mins / 6) / 10} h`}</span>
        </div>
      </div>
      <div class="plsun">
        <span class="plchip sunup">${icon('sun')} Sunrise <b>${hm(sun.rise)}</b></span><span class="plchip sundown">${icon('sun')} Sunset <b>${hm(sun.set)}</b></span>
        <span class="plchip">Twilight <b>${hm(sun.dawn)}</b> and <b>${hm(sun.dusk)}</b></span>
        <span class="hint">The greyline helps 80 and 40 m around twilight.</span>
      </div>
      <div class="plwx" id="plWx"></div>
      <h3>${icon('prop')} Bands through the activation <span class="hint">(your time; ${pr ? `solar flux ${pr.sfi}, K ${pr.k}${daysOut > 2 ? ', today\'s figures, so a rough guide that far ahead' : ''}` : 'no solar figures yet, a rough guide'})</span></h3>
      <table class="pltab"><thead><tr><th></th>${slots.map((s) => `<th>${hm(s.t)}<br><small class="hint">${s.light === 'day' ? 'day' : s.light === 'twilight' ? 'dusk/dawn' : 'night'}</small></th>`).join('')}</tr></thead>
        <tbody>${bands.map((b, i) => `<tr><td>${esc(b.band)}</td>${slots.map((s) => `<td><span class="cond ${cls(s.bands[i].cond)}">${s.bands[i].cond}</span></td>`).join('')}</tr>`).join('')}</tbody></table>
      <p>${best.length ? `Best bands on your radio: <b>${best.map((b) => `${b} m`).join(', ')}</b>` : 'Conditions look poor on HF in that window: try the low bands, or later.'}</p>
      ${satRows()}
      <h3>${icon('spotme')} Spot comment</h3>
      <div class="row"><input id="plComment" class="grow" maxlength="120" value="${esc(comment)}" /><button type="button" class="sm" id="plCopy">Copy</button></div>
      <h3>${icon('list')} Before you go</h3>
      <ul class="plcheck">
        <li><button type="button" class="sm" id="plMap">${icon('map')} Show it on the map</button>${d.saveOffline ? ` <button type="button" class="sm" id="plOffline" title="Download the map about 8 km around this place, so it works without phone signal">${icon('save')} Save map for offline</button>` : ''}</li>
        <li class="hint">Charge the battery, and check the site's rules and opening hours${park.sig === 'POTA' && park.ref ? ` (<a href="https://pota.app/#/park/${encodeURIComponent(park.ref)}" target="_blank" rel="noopener">${esc(park.ref)} on pota.app</a>)` : ''}.</li>
      </ul>
      ${scheduleHtml(t0, mins)}
      <div class="row plactions"><button type="button" class="sm" id="plSave">${icon('save')} ${planId ? 'Save changes' : 'Save'}</button>${park.ref ? '<button type="button" class="sm" id="plStart">Start this activation now</button>' : ''}</div>`;
    void fillWeather(park.lat, park.lon, t0, mins);
    $<HTMLInputElement>('plComment').addEventListener('input', (e) => { comment = (e.target as HTMLInputElement).value; commentEdited = true; });
    $('plCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(comment); d.flash('Spot comment copied'); } catch { d.flash('Couldn\'t copy: select the text and copy it', true); } });
    $('plMap').addEventListener('click', () => { if (park) { d.showOnMap(park.lat, park.lon, park.ref || park.name); dlg.close(); } });
    document.getElementById('plOffline')?.addEventListener('click', () => { if (park && d.saveOffline) d.saveOffline(`${park.ref ? `${park.ref} ` : ''}${park.name}`.trim() || park.grid, [{ lat: park.lat, lon: park.lon }], start()); });
    $('plSave').addEventListener('click', () => {
      if (!park) return;
      saveCur(t0, mins);
      fillSaved(); render(); d.flash('Saved');
    });
    const sc = dlg.querySelector<HTMLElement>('#plSchedText');
    dlg.querySelector('#plSchedCopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(sc?.textContent ?? ''); d.flash('Copied'); } catch { d.flash('Couldn\'t copy', true); } });
    dlg.querySelectorAll<HTMLElement>('[data-plsite]').forEach((b) => b.addEventListener('click', () => d.openUrl(b.dataset.plsite!)));
    dlg.querySelector('#plSchedCheck')?.addEventListener('click', async () => { await refreshPosted(); d.flash(park && allRefs({ sig: park.sig, ref: park.ref, also }).some((r) => posted.has(`${r.sig}|${r.ref}|${t0.toISOString().slice(0, 10)}`)) ? 'Found it on Spothole: scheduled ✓' : 'Not showing on Spothole yet (it can take a few minutes)'); });
    dlg.querySelector('#plPost')?.addEventListener('click', async () => {
      if (!park || posting) return;
      posting = true; render();
      const r = await postAlert(item(t0, mins), d.spotholeKey());
      posting = false;
      if (r.ok) { saveCur(t0, mins, new Date().toISOString()); fillSaved(); }
      render();
      d.flash(r.message, !r.ok);
    });
    dlg.querySelector('#plStart')?.addEventListener('click', () => { if (park) { d.startActivation(allRefs({ sig: park.sig, ref: park.ref, also })); dlg.close(); } });
  }

  $('plLook').addEventListener('click', () => void lookUp());
  for (const id of ['plRef', 'plGrid']) $(id).addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void lookUp(); } });
  for (const id of ['plDate', 'plTime', 'plMins', 'plQrp']) $(id).addEventListener('change', () => { syncForm(); render(); });
  $('plFreqs').addEventListener('change', render);
  $('plSig').addEventListener('change', () => { $<HTMLInputElement>('plRef').value = ''; park = null; cur = null; planId = ''; also = []; syncForm(); $<HTMLInputElement>(sig() ? 'plRef' : 'plGrid').focus(); });
  dlg.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('#plOpenTrip') && cur?.trip) { const id = cur.trip.id; dlg.close(); d.openTrip(id); } });

  /** Save what's open: a schedule of yours, or (for a trip's activation) what you changed about it. */
  function saveCur(t0: Date, mins: number, postedAt?: string) {
    if (!park) return;
    const all = loadPlans();
    const base: SavedPlan = { id: planId || `${Date.now()}`, sig: park.sig, ref: park.ref, name: park.name, lat: park.lat, lon: park.lon, grid: park.grid, start: t0.toISOString(), minutes: mins, modes: modes(), comment, qrp: $<HTMLInputElement>('plQrp').checked,
      also: also.length ? also : undefined, freqs: freqs() || undefined, gridFrom, postedAt: postedAt ?? cur?.postedAt, trip: cur?.trip };
    // Posted, then the time or place changed: it needs posting again.
    if (!postedAt && cur?.postedAt && (cur.start !== base.start || cur.minutes !== base.minutes || cur.grid !== base.grid)) base.postedAt = undefined;
    planId = base.id; cur = base;
    savePlans([...all.filter((x) => x.id !== base.id && !(!x.trip && !base.trip && x.ref === base.ref && x.sig === base.sig && x.start === base.start)), base]);
  }
  dlg.querySelectorAll('[data-plmode]').forEach((c) => c.addEventListener('change', render));

  /** Shown inside a panel (Activate's tab) instead of as a window: there it stays open; Close goes back (onLeave). */
  let embedHost: HTMLElement | null = null;
  let onLeave: (() => void) | null = null;
  dlg.addEventListener('close', () => { if (embedHost) onLeave?.(); });
  const showDlg = () => {
    if (embedHost) { if (dlg.parentElement !== embedHost) embedHost.replaceChildren(dlg); if (!dlg.open) dlg.show(); }
    else if (!dlg.open) dlg.showModal();
  };
  return {
    /** Show it in `host` from now on (Activate's tab); `leave` is called when it's closed there. */
    embed(host: HTMLElement, leave: () => void) { embedHost = host; onLeave = leave; dlg.classList.add('embedded'); },
    open(ref?: string, at?: [number, number], sigName = 'POTA') {
      setupAt = at ?? null;
      const now = new Date(); now.setMinutes(0, 0, 0); now.setHours(now.getHours() + 1);
      if (!$<HTMLInputElement>('plDate').value) { $<HTMLInputElement>('plDate').value = localIso(now); $<HTMLInputElement>('plTime').value = hm(now); }
      fillSaved();
      showDlg();
      void refreshPosted();
      void alertForwarding().then(() => { if (park) render(); });
      if (ref) {
        // Open its saved schedule if there is one coming up, otherwise start a new one.
        const p = entries().filter((x) => x.ref === ref && Date.parse(x.start) > Date.now() - 6 * 3600_000).sort((a, b) => a.start.localeCompare(b.start))[0];
        if (p && !at) { loadPlan(p); return; }
        planId = ''; cur = null; also = [];
        $<HTMLSelectElement>('plSig').value = SCHED_PROGRAMS.includes(sigName) ? sigName : 'POTA';
        $<HTMLInputElement>('plRef').value = ref; syncForm(); void lookUp();
      } else if (park) render(); else syncForm();
    },
  };
}

/** Typical frequencies to suggest for the best bands (MHz), by mode. */
const TYPICAL: Record<string, { ssb: string; cw: string; ft8: string }> = {
  '80': { ssb: '3.860', cw: '3.560', ft8: '3.573' }, '60': { ssb: '5.330', cw: '5.332', ft8: '5.357' }, '40': { ssb: '7.185', cw: '7.030', ft8: '7.074' },
  '30': { ssb: '', cw: '10.110', ft8: '10.136' }, '20': { ssb: '14.285', cw: '14.060', ft8: '14.074' }, '17': { ssb: '18.130', cw: '18.085', ft8: '18.100' },
  '15': { ssb: '21.300', cw: '21.060', ft8: '21.074' }, '12': { ssb: '24.950', cw: '24.910', ft8: '24.915' }, '10': { ssb: '28.400', cw: '28.060', ft8: '28.074' },
};
function suggestFreqs(bands: string[], modes: string[]): string {
  const m = modes.includes('SSB') ? 'ssb' : modes.includes('CW') ? 'cw' : 'ft8';
  return bands.slice(0, 2).map((b) => TYPICAL[b]?.[m] || TYPICAL[b]?.cw).filter(Boolean).join(' ');
}
