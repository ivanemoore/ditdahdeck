// Trip planner window: from home (or anywhere) to a destination, the references you could activate along the way
// on a map and in a list; pick the ones you want, see when you'd be at each, then schedule them, save them as
// activation plans, and export the route to Google Maps or as a GPX file.
import L from 'leaflet';
import { gridToLatLon } from '../geo';
import { savePlans, loadPlans, type SavedPlan } from '../plan';
import {
  corridorBoxes, googleMapsLinks, loadTrips, refsAlong, routeFromOsrm, saveTrips, SCHEDULE_SITES, scheduleText, stopTimes, tripGpx,
  type LatLon, type Route, type SavedTrip, type TripRef, type TripStop,
} from '../trip';
import { icon } from './icons';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayHm = (d: Date) => `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ${hm(d)}`;
const PROG_COLORS: Record<string, string> = { POTA: '#3ddc97', SOTA: '#f4a261', WWFF: '#5aa9ff', WWBOTA: '#c77dff', LLOTA: '#4cc9f0', HEMA: '#e9c46a', GMA: '#ff8fab' };
const TRIP_PROGRAMS = ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HEMA', 'GMA'];

export interface TripDeps {
  getJson: (url: string) => Promise<unknown>;
  myGrid: () => string;
  myCall: () => string;
  km: () => boolean;
  tileUrl: () => string;
  /** References you've activated before (sig|ref), to mark new ones. */
  activated: () => Set<string>;
  /** Your alerts already posted (sig|ref|yyyy-mm-dd), from Spothole. */
  postedAlerts: (call: string) => Promise<Set<string>>;
  saveFile: (name: string, text: string, mime: string) => void;
  openUrl: (url: string) => void;
  openPlanner: (ref: string) => void;
  flash: (msg: string, bad?: boolean) => void;
}

interface Place { ll: LatLon; name: string }

export function initTripPlanner(d: TripDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgTrip';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('map')} Plan a trip</h2><select id="tpSaved" class="sm" aria-label="Saved trips"></select><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="plform">
      <label>From <input id="tpFrom" placeholder="Home" size="16" /></label>
      <label>To <input id="tpTo" placeholder="Town, address or grid" size="22" /></label>
      <label>Leaving <input id="tpDate" type="date" /></label>
      <label>at <input id="tpTime" type="time" value="08:00" /></label>
      <label>Within <select id="tpCorr"><option value="5">5</option><option value="10" selected>10</option><option value="20">20</option><option value="40">40</option></select></label>
      <span class="hint" id="tpUnit">km of the road</span>
      <button type="button" class="sm primary" id="tpGo">Find references</button>
    </div>
    <div class="plform" id="tpProgs">${TRIP_PROGRAMS.map((p) => `<label><span><input type="checkbox" data-tpprog="${p}" ${p === 'POTA' || p === 'SOTA' ? 'checked' : ''}/> ${p}</span></label>`).join('')}
      <label><span><input type="checkbox" id="tpNewOnly" /> Only ones I haven't activated</span></label></div>
    <p class="hint" id="tpStatus">Pick where you're going. The route comes from OpenStreetMap (OSRM); references from Spothole.</p>
    <div class="tpbody">
      <div id="tpMap" class="tpmap"></div>
      <div class="tpside">
        <div class="tptabs"><button type="button" class="sm on" data-tptab="refs">Along the way <b id="tpNRefs">0</b></button><button type="button" class="sm" data-tptab="plan">My trip <b id="tpNStops">0</b></button></div>
        <div id="tpRefs" class="tplist"></div>
        <div id="tpPlan" class="tplist" hidden></div>
      </div>
    </div>
  </form>`;
  document.body.append(dlg);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => dlg.querySelector<T>(`#${id}`)!;

  let map: L.Map | null = null;
  let layer: L.LayerGroup | null = null;
  let route: Route | null = null;
  let from: Place | null = null, to: Place | null = null;
  let refs: TripRef[] = [];
  let stops: TripStop[] = [];
  let posted = new Set<string>();
  let tripId = '';
  const markers = new Map<string, L.CircleMarker>();
  const key = (r: { sig: string; ref: string }) => `${r.sig}|${r.ref}`;
  const progs = () => [...dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]')].filter((c) => c.checked).map((c) => c.dataset.tpprog!);
  const depart = () => { const t = new Date(`${$<HTMLInputElement>('tpDate').value}T${$<HTMLInputElement>('tpTime').value || '08:00'}`); return Number.isNaN(t.getTime()) ? new Date() : t; };
  const dist = (km: number) => (d.km() ? `${km < 10 ? km.toFixed(1) : Math.round(km)} km` : `${km / 1.609 < 10 ? (km / 1.609).toFixed(1) : Math.round(km / 1.609)} mi`);
  const corrKm = () => { const v = Number($<HTMLSelectElement>('tpCorr').value); return d.km() ? v : v * 1.609; };

  function ensureMap() {
    if (map) { map.invalidateSize(); return; }
    map = L.map($('tpMap'), { zoomControl: true }).setView([39, -98], 4);
    L.tileLayer(d.tileUrl(), { maxZoom: 16, className: 'tiles-dark', attribution: '© OpenStreetMap contributors' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }

  /** "Home", a grid square, "lat, lon", or a place name (OpenStreetMap search). */
  async function resolve(text: string, fallbackHome: boolean): Promise<Place> {
    const t = text.trim();
    if (!t && fallbackHome || /^home$/i.test(t)) {
      const ll = gridToLatLon(d.myGrid());
      if (!ll) throw new Error('Set your grid square in Settings → Station, or type where you start from');
      return { ll, name: 'Home' };
    }
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return { ll: [Number(m[1]), Number(m[2])], name: t };
    const g = /^[A-R]{2}\d{2}([A-X]{2})?$/i.test(t) ? gridToLatLon(t) : null;
    if (g) return { ll: g, name: t.toUpperCase() };
    const res = (await d.getJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(t)}&format=json&limit=1`)) as { lat: string; lon: string; display_name: string }[];
    if (!res?.length) throw new Error(`Couldn't find "${t}"`);
    return { ll: [Number(res[0].lat), Number(res[0].lon)], name: res[0].display_name.split(',').slice(0, 2).join(',') };
  }

  async function find() {
    const status = $('tpStatus');
    try {
      ensureMap();
      status.textContent = 'Finding the places…';
      from = await resolve($<HTMLInputElement>('tpFrom').value, true);
      to = await resolve($<HTMLInputElement>('tpTo').value, false);
      status.textContent = 'Working out the route…';
      route = routeFromOsrm(await d.getJson(`https://router.project-osrm.org/route/v1/driving/${from.ll[1]},${from.ll[0]};${to.ll[1]},${to.ll[0]}?overview=full&geometries=geojson`));
      await findRefs();
    } catch (e) { status.textContent = (e as Error).message; }
  }

  async function findRefs() {
    if (!route) return;
    const status = $('tpStatus');
    const p = progs();
    if (!p.length) { status.textContent = 'Pick at least one program.'; return; }
    const boxes = corridorBoxes(route, corrKm());
    const raw: unknown[] = [];
    let failedBoxes = 0;
    for (let i = 0; i < boxes.length; i++) {
      status.textContent = `Looking for references along the way… ${Math.round((i / boxes.length) * 100)}%`;
      const b = boxes[i];
      try {
        const got = await d.getJson(`https://spothole.app/api/v3/refs?bbox=${b.map((v) => v.toFixed(4)).join(',')}&activity=${encodeURIComponent(p.join(','))}`);
        if (Array.isArray(got)) raw.push(...got);
      } catch { failedBoxes++; }
    }
    refs = refsAlong(route, raw, corrKm(), p);
    const h = Math.floor(route.seconds / 3600), m = Math.round((route.seconds % 3600) / 60);
    status.textContent = `${dist(route.km)}, about ${h ? `${h} h ` : ''}${m} min of driving. ${refs.length} reference${refs.length === 1 ? '' : 's'} within ${$<HTMLSelectElement>('tpCorr').value} ${d.km() ? 'km' : 'mi'} of the road.${failedBoxes ? ` (${failedBoxes} part${failedBoxes === 1 ? '' : 's'} of the route couldn't be searched.)` : ''}`;
    void refreshPosted();
    draw();
  }

  async function refreshPosted() {
    if (!d.myCall()) return;
    try { posted = await d.postedAlerts(d.myCall()); renderPlan(); } catch { /* offline */ }
  }

  function draw() {
    if (!map || !layer || !route) return;
    layer.clearLayers(); markers.clear();
    const line = route.points.map((p) => p.ll);
    L.polyline(line, { color: '#4cc9f0', weight: 4, opacity: 0.8 }).addTo(layer);
    // Start and end: white rings with a label (no picture markers, so nothing to load).
    for (const [pl, label] of [[from, 'Start'], [to, 'End']] as const) {
      if (pl) L.circleMarker(pl.ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#111', fillOpacity: 1 }).bindTooltip(`${label}: ${esc(pl.name)}`, { permanent: true, direction: 'right', className: 'tplabel' }).addTo(layer);
    }
    const act = d.activated();
    for (const r of visibleRefs()) {
      const chosen = stops.some((s) => key(s) === key(r));
      const c = PROG_COLORS[r.sig] ?? '#ccc';
      const mk = L.circleMarker(r.ll, { radius: chosen ? 8 : 5, color: chosen ? '#fff' : c, weight: chosen ? 3 : 1, fillColor: c, fillOpacity: 0.9 })
        .bindTooltip(`${esc(r.ref)} ${esc(r.name)}<br>${r.sig} · ${dist(r.alongKm)} along, ${dist(r.offKm)} off the road${act.has(key(r)) ? '' : ' · new to you'}`)
        .on('click', () => toggle(r)).addTo(layer);
      markers.set(key(r), mk);
    }
    map.fitBounds(L.latLngBounds(line).pad(0.08));
    renderRefs(); renderPlan();
  }

  const visibleRefs = () => { const act = d.activated(); const newOnly = $<HTMLInputElement>('tpNewOnly').checked; return refs.filter((r) => !newOnly || !act.has(key(r))); };

  function toggle(r: TripRef) {
    const i = stops.findIndex((s) => key(s) === key(r));
    if (i >= 0) stops.splice(i, 1);
    else { stops.push({ ...r, stayMin: r.sig === 'SOTA' ? 90 : 45 }); stops.sort((a, b) => a.alongKm - b.alongKm); }
    const mk = markers.get(key(r));
    const chosen = i < 0;
    mk?.setStyle({ radius: chosen ? 8 : 5, color: chosen ? '#fff' : PROG_COLORS[r.sig] ?? '#ccc', weight: chosen ? 3 : 1 });
    renderRefs(); renderPlan();
  }

  function renderRefs() {
    const act = d.activated();
    const list = visibleRefs();
    $('tpNRefs').textContent = String(list.length);
    $('tpRefs').innerHTML = list.length ? list.map((r) => {
      const chosen = stops.some((s) => key(s) === key(r));
      return `<div class="tpref ${chosen ? 'on' : ''}" data-k="${esc(key(r))}">
        <label><input type="checkbox" ${chosen ? 'checked' : ''} aria-label="Add ${esc(r.ref)} to the trip" /></label>
        <span class="tpdot" style="background:${PROG_COLORS[r.sig] ?? '#ccc'}"></span>
        <span class="tpname"><b class="mono">${esc(r.ref)}</b> ${esc(r.name)}${act.has(key(r)) ? '' : ' <span class="newtag">new</span>'}<br><small class="hint">${r.sig} · ${dist(r.alongKm)} along · ${dist(r.offKm)} off the road</small></span>
      </div>`;
    }).join('') : `<p class="hint emptystate">${route ? 'No references within that distance: try a wider corridor or more programs.' : 'The references along your route show here.'}</p>`;
  }

  function renderPlan() {
    $('tpNStops').textContent = String(stops.length);
    if (!route || !from || !to) { $('tpPlan').innerHTML = '<p class="hint emptystate">Find a route first.</p>'; return; }
    const { times, arriveDest } = stopTimes(route, depart(), stops);
    const z = (dd: Date) => dd.toISOString().slice(0, 10);
    $('tpPlan').innerHTML = `
      <div class="tpstop tpend"><b>Leave ${esc(from.name)}</b><span class="hint">${dayHm(depart())}</span></div>
      ${stops.map((s, i) => {
        const t = times[i];
        const site = SCHEDULE_SITES[s.sig];
        const isPosted = posted.has(`${s.sig}|${s.ref}|${z(t.arrive)}`);
        return `<div class="tpstop" data-i="${i}">
          <div class="tpstophead"><span class="tpdot" style="background:${PROG_COLORS[s.sig] ?? '#ccc'}"></span><b class="mono">${esc(s.ref)}</b> ${esc(s.name)}<span class="spacer"></span>
            <button type="button" class="sm" data-tpdel="${i}" aria-label="Remove">✕</button></div>
          <div class="tpstopmeta hint">${t.driveMin} min drive · arrive ${dayHm(t.arrive)} · stay
            <select data-tpstay="${i}">${[15, 30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${m === s.stayMin ? 'selected' : ''}>${m < 60 ? `${m} min` : `${m / 60} h`}</option>`).join('')}</select> · leave ${hm(t.leave)}</div>
          <div class="tpstopact">${site ? (isPosted ? `<span class="good">✓ Scheduled on ${esc(site.label)}</span>` : `<button type="button" class="sm" data-tpsched="${i}" title="${esc(site.how)}">Schedule on ${esc(site.label)}…</button>`) : '<span class="hint">No scheduling for this program</span>'}
            <button type="button" class="sm" data-tpplan="${i}" title="Sun times, likely bands and a spot comment for this stop">Activation plan…</button></div>
        </div>`;
      }).join('')}
      <div class="tpstop tpend"><b>Arrive ${esc(to.name)}</b><span class="hint">${dayHm(arriveDest)}</span></div>
      <div class="row tpactions">
        <button type="button" class="sm primary" id="tpGmaps">${icon('map')} Open in Google Maps</button>
        <button type="button" class="sm" id="tpGpx">Export GPX</button>
        <button type="button" class="sm" id="tpSave">${icon('save')} Save trip</button>
        <button type="button" class="sm" id="tpToPlans" ${stops.length ? '' : 'disabled'}>Add stops to my plans</button>
      </div>
      <div id="tpSched" class="tpsched" hidden></div>`;
  }

  function showSchedule(i: number) {
    if (!route) return;
    const s = stops[i];
    const { times } = stopTimes(route, depart(), stops);
    const t = times[i];
    const site = SCHEDULE_SITES[s.sig];
    const text = scheduleText(s, t.arrive, t.leave, d.myCall() || 'MYCALL', '');
    const box = $('tpSched');
    box.hidden = false;
    box.innerHTML = `<b>Schedule ${esc(s.sig)} ${esc(s.ref)}</b>
      <p class="hint">${esc(site.how)}. These programs don't let other apps post for you, so DitDahDeck opens ${esc(site.label)} and gives you the details to copy. Once it's posted, it shows as scheduled here.</p>
      <table class="sattab"><tbody>
        <tr><td>Reference</td><td class="mono">${esc(s.ref)}</td></tr>
        <tr><td>Start (UTC)</td><td class="mono">${esc(t.arrive.toISOString().slice(0, 16).replace('T', ' '))}</td></tr>
        <tr><td>End (UTC)</td><td class="mono">${esc(t.leave.toISOString().slice(0, 16).replace('T', ' '))}</td></tr>
        <tr><td>Your time</td><td>${esc(dayHm(t.arrive))} to ${esc(hm(t.leave))}</td></tr>
      </tbody></table>
      <div class="row"><input id="tpSchedText" class="grow" value="${esc(text)}" /><button type="button" class="sm" id="tpCopy">Copy</button>
        <button type="button" class="sm primary" id="tpOpenSite">Open ${esc(site.label)}</button><button type="button" class="sm" id="tpRecheck" title="Look for your posted alert">Check</button></div>`;
    $('tpCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($<HTMLInputElement>('tpSchedText').value); d.flash('Copied'); } catch { d.flash('Couldn\'t copy', true); } });
    $('tpOpenSite').addEventListener('click', () => d.openUrl(site.url));
    $('tpRecheck').addEventListener('click', async () => { await refreshPosted(); d.flash(posted.has(`${s.sig}|${s.ref}|${t.arrive.toISOString().slice(0, 10)}`) ? 'Found it: scheduled ✓' : 'Not showing yet (it can take a few minutes to appear)'); });
    box.scrollIntoView({ block: 'nearest' });
  }

  function current(): SavedTrip | null {
    if (!from || !to || !route) return null;
    const line = route.points.filter((_, i) => i % Math.max(1, Math.floor(route!.points.length / 600)) === 0).map((p) => p.ll);
    return { id: tripId || `${Date.now()}`, name: `${from.name} to ${to.name}`, from, to, depart: depart().toISOString(), corridorKm: corrKm(), programs: progs(), stops, route: { km: route.km, seconds: route.seconds, line } };
  }

  $('tpPlan').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-tpdel]'), sch = t.closest<HTMLElement>('[data-tpsched]'), pl = t.closest<HTMLElement>('[data-tpplan]');
    if (del) { const s = stops[Number(del.dataset.tpdel)]; if (s) toggle(s); }
    if (sch) showSchedule(Number(sch.dataset.tpsched));
    if (pl) { const s = stops[Number(pl.dataset.tpplan)]; if (s) { if (s.sig === 'POTA') d.openPlanner(s.ref); else d.flash('The activation plan looks up POTA parks; for others use the grid square ' + (s.grid ?? ''), true); } }
    if (t.closest('#tpGmaps') && from && to) {
      const links = googleMapsLinks(from.ll, to.ll, stops.map((s) => s.ll));
      if (links.length > 1) d.flash(`Google Maps takes 9 stops at a time: opening ${links.length} parts of the trip`);
      links.forEach((u, i) => setTimeout(() => d.openUrl(u), i * 400));
    }
    if (t.closest('#tpGpx') && route && from && to) {
      const { times } = stopTimes(route, depart(), stops);
      const name = `${from.name} to ${to.name}`;
      d.saveFile(`${name.replace(/[^\w .-]+/g, '').trim() || 'trip'}.gpx`, tripGpx(name, route, stops.map((s, i) => ({ ...s, arrive: times[i].arrive })), from, to), 'application/gpx+xml');
    }
    if (t.closest('#tpSave')) {
      const c = current(); if (!c) return;
      tripId = c.id;
      saveTrips([...loadTrips().filter((x) => x.id !== c.id), c]); fillSaved(); d.flash('Trip saved');
    }
    if (t.closest('#tpToPlans') && route) {
      const { times } = stopTimes(route, depart(), stops);
      const plans: SavedPlan[] = stops.map((s, i) => ({ id: `${Date.now()}-${i}`, sig: s.sig, ref: s.ref, name: s.name, lat: s.ll[0], lon: s.ll[1], grid: s.grid ?? '', start: times[i].arrive.toISOString(), minutes: s.stayMin, modes: ['SSB', 'CW'], comment: `${s.sig} ${s.ref}${s.name ? ` · ${s.name.slice(0, 28)}` : ''}` }));
      const all = loadPlans().filter((p) => !plans.some((q) => q.ref === p.ref && q.start === p.start));
      savePlans([...all, ...plans]);
      d.flash(`${plans.length} stop${plans.length === 1 ? '' : 's'} added to your activation plans`);
    }
  });
  $('tpPlan').addEventListener('change', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-tpstay]');
    if (s) { stops[Number(s.dataset.tpstay)].stayMin = Number(s.value); renderPlan(); }
  });
  $('tpRefs').addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.tpref');
    if (!row) return;
    const r = refs.find((x) => key(x) === row.dataset.k);
    if (!r) return;
    if ((e.target as HTMLElement).tagName !== 'INPUT') map?.panTo(r.ll);
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).closest('label')) toggle(r);
  });
  dlg.querySelectorAll<HTMLElement>('[data-tptab]').forEach((b) => b.addEventListener('click', () => {
    dlg.querySelectorAll('[data-tptab]').forEach((x) => x.classList.toggle('on', x === b));
    $('tpRefs').hidden = b.dataset.tptab !== 'refs';
    $('tpPlan').hidden = b.dataset.tptab !== 'plan';
  }));
  $('tpGo').addEventListener('click', () => void find());
  $('tpTo').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void find(); } });
  $('tpCorr').addEventListener('change', () => void findRefs());
  dlg.querySelectorAll('[data-tpprog]').forEach((c) => c.addEventListener('change', () => void findRefs()));
  $('tpNewOnly').addEventListener('change', draw);
  for (const id of ['tpDate', 'tpTime']) $(id).addEventListener('change', renderPlan);

  function fillSaved() {
    const all = loadTrips();
    const sel = $<HTMLSelectElement>('tpSaved');
    sel.innerHTML = `<option value="">Saved trips (${all.length})</option>` + all.slice().reverse().map((t) => `<option value="${esc(t.id)}">${esc(new Date(t.depart).toLocaleDateString())} · ${esc(t.name)} (${t.stops.length})</option>`).join('');
    sel.hidden = !all.length;
  }
  $<HTMLSelectElement>('tpSaved').addEventListener('change', (e) => {
    const t = loadTrips().find((x) => x.id === (e.target as HTMLSelectElement).value);
    if (!t) return;
    tripId = t.id; from = t.from; to = t.to; stops = t.stops.slice();
    $<HTMLInputElement>('tpFrom').value = t.from.name; $<HTMLInputElement>('tpTo').value = t.to.name;
    const dt = new Date(t.depart);
    $<HTMLInputElement>('tpDate').value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`; $<HTMLInputElement>('tpTime').value = hm(dt);
    dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]').forEach((c) => { c.checked = t.programs.includes(c.dataset.tpprog!); });
    void find(); // fresh route and references; the saved stops are kept
    dlg.querySelector<HTMLElement>('[data-tptab="plan"]')?.click();
  });

  return {
    open() {
      if (!$<HTMLInputElement>('tpDate').value) { const n = new Date(); n.setDate(n.getDate() + 1); $<HTMLInputElement>('tpDate').value = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; }
      $('tpUnit').textContent = `${d.km() ? 'km' : 'miles'} of the road`;
      fillSaved();
      dlg.showModal();
      setTimeout(ensureMap, 50);
    },
  };
}
