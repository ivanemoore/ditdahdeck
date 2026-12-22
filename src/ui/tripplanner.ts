// Trip planner window: from home (or anywhere) to a destination and, for a round trip, back again. Each way has its
// own route, which you can reshape by clicking the line to add a point and dragging it; the references you could
// activate along each way show on the map and in a list. Pick the ones you want, see when you'd be at each, then
// schedule them, save them as activation plans, and export to Google Maps or GPX.
import L from 'leaflet';
import { gridToLatLon } from '../geo';
import { loadPlans, savePlans, type SavedPlan } from '../plan';
import {
  corridorBoxes, googleMapsLinks, insertVia, legWaypoints, loadTrips, neighbours, osrmUrl, refsAlong, routeFromOsrm, saveTrips, SCHEDULE_SITES,
  scheduleText, stopTimes, tripGpx, tripLegs, type LatLon, type Route, type SavedTrip, type TripRef, type TripStop,
} from '../trip';
import { icon } from './icons';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayHm = (d: Date) => `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ${hm(d)}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const PROG_COLORS: Record<string, string> = { POTA: '#3ddc97', SOTA: '#f4a261', WWFF: '#5aa9ff', WWBOTA: '#c77dff', LLOTA: '#4cc9f0', HEMA: '#e9c46a', GMA: '#ff8fab' };
const TRIP_PROGRAMS = ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HEMA', 'GMA'];
const LEG_COLORS = ['#4cc9f0', '#c77dff'];
const LEG_NAMES = ['Going', 'Coming back'];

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
interface Leg { from: Place | null; to: Place | null; vias: LatLon[]; route: Route | null; refs: TripRef[]; stops: TripStop[]; failed: number; busy: boolean }
const newLeg = (): Leg => ({ from: null, to: null, vias: [], route: null, refs: [], stops: [], failed: 0, busy: false });

export function initTripPlanner(d: TripDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgTrip';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead"><h2>${icon('map')} Plan a trip</h2><select id="tpSaved" class="sm" aria-label="Saved trips"></select><span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="plform">
      <label>From <input id="tpFrom" placeholder="Home" size="14" /></label>
      <label>To <input id="tpTo" placeholder="Town, address or grid" size="20" /></label>
      <label>Leaving <input id="tpDate" type="date" /></label>
      <label>at <input id="tpTime" type="time" value="08:00" /></label>
      <label><span><input type="checkbox" id="tpRound" checked /> Round trip</span></label>
      <label class="tpret">Coming back <input id="tpRDate" type="date" /></label>
      <label class="tpret">at <input id="tpRTime" type="time" value="09:00" /></label>
    </div>
    <div class="plform">
      <label>Within <select id="tpCorr"><option value="5">5</option><option value="10" selected>10</option><option value="20">20</option><option value="40">40</option></select></label>
      <span class="hint" id="tpUnit">km of the road</span>
      ${TRIP_PROGRAMS.map((p) => `<label><span><input type="checkbox" data-tpprog="${p}" ${p === 'POTA' || p === 'SOTA' ? 'checked' : ''}/> ${p}</span></label>`).join('')}
      <label><span><input type="checkbox" id="tpNewOnly" /> Only ones I haven't activated</span></label>
      <button type="button" class="sm primary" id="tpGo">Find references</button>
    </div>
    <p class="hint" id="tpStatus">Pick where you're going. Routes come from OpenStreetMap (OSRM); references from Spothole.</p>
    <div class="tpbody">
      <div class="tpmapwrap">
        <div class="tplegs" id="tpLegs">
          <button type="button" class="sm on" data-tpleg="0"></button>
          <button type="button" class="sm" data-tpleg="1"></button>
          <label class="tpsame"><span><input type="checkbox" id="tpSame" checked /> Same way back</span></label>
          <button type="button" class="sm" id="tpResetRoute" title="Remove the points you added to this way">Reset route</button>
        </div>
        <div id="tpMap" class="tpmap"></div>
        <p class="hint tpmaphint">Drag the route onto another road to change it. Drag a point to move it, click it to remove it. Click a reference to add it to the trip.</p>
      </div>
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
  let legs: Leg[] = [newLeg(), newLeg()];
  let cur = 0;
  let posted = new Set<string>();
  let tripId = '';
  let fitDone = false;
  const markers = new Map<string, L.CircleMarker>();
  const key = (r: { sig: string; ref: string }) => `${r.sig}|${r.ref}`;
  const round = () => $<HTMLInputElement>('tpRound').checked;
  const same = () => $<HTMLInputElement>('tpSame').checked;
  const active = () => (round() ? [0, 1] : [0]);
  const progs = () => [...dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]')].filter((c) => c.checked).map((c) => c.dataset.tpprog!);
  const when = (dateId: string, timeId: string, def: string) => { const t = new Date(`${$<HTMLInputElement>(dateId).value}T${$<HTMLInputElement>(timeId).value || def}`); return Number.isNaN(t.getTime()) ? new Date() : t; };
  const departOf = (i: number) => (i === 0 ? when('tpDate', 'tpTime', '08:00') : when('tpRDate', 'tpRTime', '09:00'));
  const dist = (km: number) => (d.km() ? `${km < 10 ? km.toFixed(1) : Math.round(km)} km` : `${km / 1.609 < 10 ? (km / 1.609).toFixed(1) : Math.round(km / 1.609)} mi`);
  const corrKm = () => { const v = Number($<HTMLSelectElement>('tpCorr').value); return d.km() ? v : v * 1.609; };
  const dur = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return `${h ? `${h} h ` : ''}${m} min`; };

  function ensureMap() {
    if (map) { map.invalidateSize(); return; }
    map = L.map($('tpMap'), { zoomControl: true }).setView([39, -98], 4);
    L.tileLayer(d.tileUrl(), { maxZoom: 16, className: 'tiles-dark', attribution: '© OpenStreetMap contributors' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }

  /** "Home", a grid square, "lat, lon", or a place name (OpenStreetMap search). */
  async function resolve(text: string, fallbackHome: boolean): Promise<Place> {
    const t = text.trim();
    if ((!t && fallbackHome) || /^home$/i.test(t)) {
      const ll = gridToLatLon(d.myGrid());
      if (!ll) throw new Error('Set your grid square in Settings → Station, or type where you start from');
      return { ll, name: 'Home' };
    }
    if (!t) throw new Error('Type where you\'re going');
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return { ll: [Number(m[1]), Number(m[2])], name: t };
    const g = /^[A-R]{2}\d{2}([A-X]{2})?$/i.test(t) ? gridToLatLon(t) : null;
    if (g) return { ll: g, name: t.toUpperCase() };
    const res = (await d.getJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(t)}&format=json&limit=1`)) as { lat: string; lon: string; display_name: string }[];
    if (!res?.length) throw new Error(`Couldn't find "${t}"`);
    return { ll: [Number(res[0].lat), Number(res[0].lon)], name: res[0].display_name.split(',').slice(0, 2).join(',') };
  }

  async function find() {
    try {
      ensureMap();
      setStatus('Finding the places…');
      const from = await resolve($<HTMLInputElement>('tpFrom').value, true);
      const to = await resolve($<HTMLInputElement>('tpTo').value, false);
      const moved = (a: Place | null, b: Place) => !a || a.ll[0] !== b.ll[0] || a.ll[1] !== b.ll[1];
      // New places: start the routes afresh (keep shaping and stops when only the date or programs changed).
      if (moved(legs[0].from, from) || moved(legs[0].to, to)) legs = [newLeg(), newLeg()];
      legs[0].from = from; legs[0].to = to;
      legs[1].from = to; legs[1].to = from;
      if (same()) legs[1].vias = legs[0].vias.slice().reverse();
      fitDone = false;
      if (!round()) cur = 0;
      await Promise.all(active().map((i) => routeLeg(i)));
    } catch (e) { setStatus((e as Error).message); }
  }

  /** Route one way through its via points, then look for references along it. */
  async function routeLeg(i: number) {
    const leg = legs[i];
    if (!leg.from || !leg.to) return;
    leg.busy = true; setStatus();
    try {
      leg.route = routeFromOsrm(await d.getJson(osrmUrl([leg.from.ll, ...leg.vias, leg.to.ll])));
      await findRefs(i);
    } catch (e) { leg.busy = false; setStatus(`${LEG_NAMES[i]}: ${(e as Error).message}`); }
  }

  async function findRefs(i: number) {
    const leg = legs[i];
    if (!leg.route) return;
    const p = progs();
    if (!p.length) { leg.busy = false; setStatus('Pick at least one program.'); return; }
    leg.busy = true;
    const boxes = corridorBoxes(leg.route, corrKm());
    const raw: unknown[] = [];
    leg.failed = 0;
    for (let b = 0; b < boxes.length; b++) {
      setStatus(`${LEG_NAMES[i]}: looking for references along the way… ${Math.round((b / boxes.length) * 100)}%`);
      try {
        const got = await d.getJson(`https://spothole.app/api/v3/refs?bbox=${boxes[b].map((v) => v.toFixed(4)).join(',')}&activity=${encodeURIComponent(p.join(','))}`);
        if (Array.isArray(got)) raw.push(...got);
      } catch { leg.failed++; }
    }
    leg.refs = refsAlong(leg.route, raw, corrKm(), p);
    // Stops picked before a route change: keep those still near the road, with their new place along it.
    const before = leg.stops.length;
    leg.stops = leg.stops.flatMap((s) => { const r = leg.refs.find((x) => key(x) === key(s)); return r ? [{ ...r, stayMin: s.stayMin }] : []; }).sort((a, b) => a.alongKm - b.alongKm);
    const lost = before - leg.stops.length;
    if (lost > 0) d.flash(`${lost} stop${lost === 1 ? ' is' : 's are'} no longer near the ${LEG_NAMES[i].toLowerCase()} route and ${lost === 1 ? 'was' : 'were'} taken off`, true);
    leg.busy = false;
    setStatus();
    void refreshPosted();
    draw();
  }

  function setStatus(msg?: string) {
    if (msg) { $('tpStatus').textContent = msg; return; }
    const parts = active().map((i) => {
      const l = legs[i];
      if (l.busy) return `${LEG_NAMES[i]}: working…`;
      if (!l.route) return '';
      return `${round() ? `${LEG_NAMES[i]}: ` : ''}${dist(l.route.km)}, about ${dur(l.route.seconds)} of driving, ${l.refs.length} reference${l.refs.length === 1 ? '' : 's'}${l.failed ? ` (${l.failed} part${l.failed === 1 ? '' : 's'} couldn't be searched)` : ''}`;
    }).filter(Boolean);
    if (parts.length) $('tpStatus').textContent = `${parts.join(' · ')}. Within ${$<HTMLSelectElement>('tpCorr').value} ${d.km() ? 'km' : 'mi'} of the road.`;
  }

  async function refreshPosted() {
    if (!d.myCall()) return;
    try { posted = await d.postedAlerts(d.myCall()); renderPlan(); } catch { /* offline */ }
  }

  const visibleRefs = (leg: Leg) => { const act = d.activated(); const newOnly = $<HTMLInputElement>('tpNewOnly').checked; return leg.refs.filter((r) => !newOnly || !act.has(key(r))); };

  function draw() {
    if (!map || !layer) return;
    layer.clearLayers(); markers.clear();
    const bounds: LatLon[] = [];
    // The other way first (dimmed and dashed, underneath), then this one.
    for (const i of active().sort((a) => (a === cur ? 1 : -1))) {
      const leg = legs[i];
      if (!leg.route) continue;
      const line = leg.route.points.map((p) => p.ll);
      bounds.push(...line);
      const mine = i === cur;
      L.polyline(line, { color: LEG_COLORS[i], weight: mine ? 5 : 3, opacity: mine ? 0.9 : 0.45, dashArray: mine ? undefined : '6 6', interactive: false }).addTo(layer);
      if (!mine) continue;
      // A wide invisible line on top makes the route easy to grab: press on it and drag to another road.
      L.polyline(line, { color: '#000', weight: 18, opacity: 0, className: 'tpclick' }).on('mousedown', (e: L.LeafletMouseEvent) => startRouteDrag(i, e)).addTo(layer);
      leg.vias.forEach((v, j) => {
        L.marker(v, { draggable: true, icon: L.divIcon({ className: `tpvia tpvia${i}`, iconSize: [16, 16], html: '' }), title: 'Drag to change the road; click to remove' })
          .on('dragend', (e) => { const p = (e.target as L.Marker).getLatLng(); leg.vias[j] = [p.lat, p.lng]; void viasChanged(); })
          .on('click', () => { leg.vias.splice(j, 1); void viasChanged(); })
          .addTo(layer!);
      });
    }
    for (const [pl, label] of [[legs[0].from, 'Start'], [legs[0].to, round() ? 'Turn around' : 'End']] as const) {
      if (pl) L.circleMarker(pl.ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#111', fillOpacity: 1 }).bindTooltip(`${label}: ${esc(pl.name)}`, { permanent: true, direction: 'right', className: 'tplabel' }).addTo(layer);
    }
    const act = d.activated();
    const leg = legs[cur];
    for (const r of visibleRefs(leg)) {
      const chosen = leg.stops.some((s) => key(s) === key(r));
      const other = round() && legs[1 - cur].stops.some((s) => key(s) === key(r));
      const c = PROG_COLORS[r.sig] ?? '#ccc';
      const mk = L.circleMarker(r.ll, { radius: chosen ? 8 : 5, color: chosen ? '#fff' : c, weight: chosen ? 3 : 1, fillColor: c, fillOpacity: 0.9 })
        .bindTooltip(`${esc(r.ref)} ${esc(r.name)}<br>${r.sig} · ${dist(r.alongKm)} along, ${dist(r.offKm)} off the road${act.has(key(r)) ? '' : ' · new to you'}${other ? ` · already on the ${LEG_NAMES[1 - cur].toLowerCase()} list` : ''}`)
        .on('click', () => toggle(r)).addTo(layer);
      markers.set(key(r), mk);
    }
    if (bounds.length && !fitDone) { map.fitBounds(L.latLngBounds(bounds).pad(0.08)); fitDone = true; }
    renderRefs(); renderPlan(); syncLegUi();
  }

  /**
   * Press on the route and drag: a point follows the pointer, with a dashed line from the fixed points either side,
   * and where you let go the route is worked out again through it. A press without a drag changes nothing.
   */
  function startRouteDrag(i: number, e: L.LeafletMouseEvent) {
    const leg = legs[i];
    if (!map || !layer || !leg.route || !leg.from || !leg.to) return;
    L.DomEvent.stop(e);
    e.originalEvent?.preventDefault();
    const m = map, lay = layer, route = leg.route;
    const press: LatLon = [e.latlng.lat, e.latlng.lng];
    const pressPx = m.latLngToContainerPoint(e.latlng);
    const [prev, next] = neighbours(route, [leg.from.ll, leg.to.ll], leg.vias, press);
    const band = L.polyline([prev, press, next], { color: LEG_COLORS[i], weight: 3, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(lay);
    const dot = L.marker(press, { interactive: false, icon: L.divIcon({ className: `tpvia tpvia${i} tpdragging`, iconSize: [16, 16], html: '' }) }).addTo(lay);
    let moved = false;
    m.dragging.disable();
    dlg.classList.add('tpdraggingroute');
    const move = (ev: L.LeafletMouseEvent) => {
      if (!moved && m.latLngToContainerPoint(ev.latlng).distanceTo(pressPx) < 6) return;
      moved = true;
      dot.setLatLng(ev.latlng); band.setLatLngs([prev, ev.latlng, next]);
    };
    const end = () => {
      m.off('mousemove', move); m.off('mouseup', end); document.removeEventListener('pointerup', end); document.removeEventListener('mouseup', end);
      m.dragging.enable();
      dlg.classList.remove('tpdraggingroute');
      const p = dot.getLatLng();
      band.remove(); dot.remove();
      if (!moved) return;
      leg.vias = insertVia(route, leg.vias, [p.lat, p.lng], press);
      void viasChanged();
    };
    m.on('mousemove', move); m.on('mouseup', end);
    document.addEventListener('pointerup', end); document.addEventListener('mouseup', end); // let go outside the map
  }
  /** After shaping one way: route it again; with "Same way back", the way back follows the way there. */
  async function viasChanged() {
    if (round() && same()) {
      if (cur === 1) { $<HTMLInputElement>('tpSame').checked = false; d.flash('The way back now has its own route (Same way back is off)'); } // shaping the way back makes it its own route
      else legs[1].vias = legs[0].vias.slice().reverse();
    }
    const jobs = [routeLeg(cur)];
    if (round() && same() && cur === 0) jobs.push(routeLeg(1));
    await Promise.all(jobs);
  }

  function toggle(r: TripRef) {
    const leg = legs[cur];
    const i = leg.stops.findIndex((s) => key(s) === key(r));
    if (i >= 0) leg.stops.splice(i, 1);
    else { leg.stops.push({ ...r, stayMin: r.sig === 'SOTA' ? 90 : 45 }); leg.stops.sort((a, b) => a.alongKm - b.alongKm); }
    const chosen = i < 0;
    markers.get(key(r))?.setStyle({ radius: chosen ? 8 : 5, color: chosen ? '#fff' : PROG_COLORS[r.sig] ?? '#ccc', weight: chosen ? 3 : 1 });
    renderRefs(); renderPlan(); syncLegUi();
  }

  function renderRefs() {
    const act = d.activated();
    const leg = legs[cur];
    const list = visibleRefs(leg);
    $('tpNRefs').textContent = String(list.length);
    $('tpRefs').innerHTML = (round() && leg.from ? `<p class="hint tpleghead">${LEG_NAMES[cur]}: ${esc(leg.from.name)} → ${esc(leg.to?.name ?? '')}</p>` : '') + (list.length ? list.map((r) => {
      const chosen = leg.stops.some((s) => key(s) === key(r));
      const other = round() && legs[1 - cur].stops.some((s) => key(s) === key(r));
      return `<div class="tpref ${chosen ? 'on' : ''}" data-k="${esc(key(r))}">
        <label><input type="checkbox" ${chosen ? 'checked' : ''} aria-label="Add ${esc(r.ref)} to the trip" /></label>
        <span class="tpdot" style="background:${PROG_COLORS[r.sig] ?? '#ccc'}"></span>
        <span class="tpname"><b class="mono">${esc(r.ref)}</b> ${esc(r.name)}${act.has(key(r)) ? '' : ' <span class="newtag">new</span>'}${other ? ` <span class="hint">(on the ${LEG_NAMES[1 - cur].toLowerCase()} list)</span>` : ''}<br><small class="hint">${r.sig} · ${dist(r.alongKm)} along · ${dist(r.offKm)} off the road</small></span>
      </div>`;
    }).join('') : `<p class="hint emptystate">${leg.route ? 'No references within that distance: try a wider corridor, more programs, or reshape the route.' : 'The references along your route show here.'}</p>`);
  }

  function legPlanHtml(i: number): string {
    const leg = legs[i];
    if (!leg.route || !leg.from || !leg.to) return '';
    const { times, arriveDest } = stopTimes(leg.route, departOf(i), leg.stops);
    return `${round() ? `<h3 class="tpleghead"><i class="tpline" style="background:${LEG_COLORS[i]}"></i> ${LEG_NAMES[i]}</h3>` : ''}
      <div class="tpstop tpend"><b>Leave ${esc(leg.from.name)}</b><span class="hint">${dayHm(departOf(i))}</span></div>
      ${leg.stops.map((s, j) => {
        const t = times[j];
        const site = SCHEDULE_SITES[s.sig];
        const isPosted = posted.has(`${s.sig}|${s.ref}|${t.arrive.toISOString().slice(0, 10)}`);
        return `<div class="tpstop">
          <div class="tpstophead"><span class="tpdot" style="background:${PROG_COLORS[s.sig] ?? '#ccc'}"></span><b class="mono">${esc(s.ref)}</b> ${esc(s.name)}<span class="spacer"></span>
            <button type="button" class="sm" data-tpdel="${i}:${j}" aria-label="Remove">✕</button></div>
          <div class="tpstopmeta hint">${t.driveMin} min drive · arrive ${dayHm(t.arrive)} · stay
            <select data-tpstay="${i}:${j}">${[15, 30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${m === s.stayMin ? 'selected' : ''}>${m < 60 ? `${m} min` : `${m / 60} h`}</option>`).join('')}</select> · leave ${hm(t.leave)}</div>
          <div class="tpstopact">${site ? (isPosted ? `<span class="good">✓ Scheduled on ${esc(site.label)}</span>` : `<button type="button" class="sm" data-tpsched="${i}:${j}" title="${esc(site.how)}">Schedule on ${esc(site.label)}…</button>`) : '<span class="hint">No scheduling for this program</span>'}
            ${s.sig === 'POTA' ? `<button type="button" class="sm" data-tpplan="${i}:${j}" title="Sun times, likely bands and a spot comment for this stop">Activation plan…</button>` : ''}</div>
        </div>`;
      }).join('')}
      <div class="tpstop tpend"><b>Arrive ${esc(leg.to.name)}</b><span class="hint">${dayHm(arriveDest)}</span></div>
      <div class="row tpactions"><button type="button" class="sm" data-tpgmaps="${i}">${icon('map')} ${round() ? `${LEG_NAMES[i]} in` : 'Open in'} Google Maps</button></div>`;
  }

  function renderPlan() {
    const n = active().reduce((a, i) => a + legs[i].stops.length, 0);
    $('tpNStops').textContent = String(n);
    if (!legs[0].route) { $('tpPlan').innerHTML = '<p class="hint emptystate">Find a route first.</p>'; return; }
    const backEarly = round() && departOf(1) < departOf(0);
    $('tpPlan').innerHTML = active().map(legPlanHtml).join('') + `
      ${backEarly ? '<p class="bad">Coming back is set before you leave: check the dates.</p>' : ''}
      <div class="row tpactions">
        <button type="button" class="sm" id="tpGpx">Export GPX</button>
        <button type="button" class="sm" id="tpSave">${icon('save')} Save trip</button>
        <button type="button" class="sm" id="tpToPlans" ${n ? '' : 'disabled'}>Add stops to my plans</button>
      </div>
      <div id="tpSched" class="tpsched" hidden></div>`;
  }

  function syncLegUi() {
    dlg.querySelectorAll<HTMLElement>('.tpret').forEach((e) => { e.hidden = !round(); });
    dlg.querySelectorAll<HTMLElement>('[data-tpleg], .tpsame').forEach((e) => { e.hidden = !round(); });
    dlg.querySelectorAll<HTMLElement>('[data-tpleg]').forEach((b) => {
      const i = Number(b.dataset.tpleg);
      b.classList.toggle('on', i === cur);
      const n = legs[i].stops.length;
      b.innerHTML = `<i class="tpline" style="background:${LEG_COLORS[i]}"></i> ${LEG_NAMES[i]}${n ? ` <b>${n}</b>` : ''}`;
    });
    $('tpResetRoute').hidden = !legs[cur].vias.length;
  }
  function selectLeg(i: number) { cur = i; draw(); }

  function showSchedule(i: number, j: number) {
    const leg = legs[i];
    if (!leg.route) return;
    const s = leg.stops[j];
    const t = stopTimes(leg.route, departOf(i), leg.stops).times[j];
    const site = SCHEDULE_SITES[s.sig];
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
      <div class="row"><input id="tpSchedText" class="grow" value="${esc(scheduleText(s, t.arrive, t.leave, d.myCall() || 'MYCALL', ''))}" /><button type="button" class="sm" id="tpCopy">Copy</button>
        <button type="button" class="sm primary" id="tpOpenSite">Open ${esc(site.label)}</button><button type="button" class="sm" id="tpRecheck" title="Look for your posted alert">Check</button></div>`;
    $('tpCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($<HTMLInputElement>('tpSchedText').value); d.flash('Copied'); } catch { d.flash('Couldn\'t copy', true); } });
    $('tpOpenSite').addEventListener('click', () => d.openUrl(site.url));
    $('tpRecheck').addEventListener('click', async () => { await refreshPosted(); d.flash(posted.has(`${s.sig}|${s.ref}|${t.arrive.toISOString().slice(0, 10)}`) ? 'Found it: scheduled ✓' : 'Not showing yet (it can take a few minutes to appear)'); });
    box.scrollIntoView({ block: 'nearest' });
  }

  function current(): SavedTrip | null {
    const a = legs[0];
    if (!a.from || !a.to) return null;
    return {
      id: tripId || `${Date.now()}`, name: `${a.from.name} ${round() ? 'and back to' : 'to'} ${a.to.name}`.replace(' and back to ', ' ↔ '), corridorKm: corrKm(), programs: progs(), sameWayBack: same(),
      legs: active().filter((i) => legs[i].from && legs[i].to).map((i) => ({ from: legs[i].from!, to: legs[i].to!, depart: departOf(i).toISOString(), vias: legs[i].vias, stops: legs[i].stops })),
    };
  }
  const idx = (v: string) => v.split(':').map(Number) as [number, number];

  $('tpPlan').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-tpdel]'), sch = t.closest<HTMLElement>('[data-tpsched]'), pl = t.closest<HTMLElement>('[data-tpplan]'), gm = t.closest<HTMLElement>('[data-tpgmaps]');
    if (del) { const [i, j] = idx(del.dataset.tpdel!); legs[i].stops.splice(j, 1); draw(); }
    if (sch) { const [i, j] = idx(sch.dataset.tpsched!); showSchedule(i, j); }
    if (pl) { const [i, j] = idx(pl.dataset.tpplan!); const s = legs[i].stops[j]; if (s) d.openPlanner(s.ref); }
    if (gm) {
      const leg = legs[Number(gm.dataset.tpgmaps)];
      if (!leg.route || !leg.from || !leg.to) return;
      // The via points go in too, so Google takes the same roads.
      const links = googleMapsLinks(leg.from.ll, leg.to.ll, legWaypoints(leg.route, leg.stops, leg.vias));
      if (links.length > 1) d.flash(`Google Maps takes 9 stops at a time: opening ${links.length} parts`);
      links.forEach((u, k) => setTimeout(() => d.openUrl(u), k * 400));
    }
    if (t.closest('#tpGpx')) {
      const c = current(); if (!c) return;
      const gl = active().filter((i) => legs[i].route).map((i) => {
        const l = legs[i]; const { times } = stopTimes(l.route!, departOf(i), l.stops);
        return { name: `${LEG_NAMES[i]}: ${l.from!.name} to ${l.to!.name}`, route: l.route!, stops: l.stops.map((s, k) => ({ ...s, arrive: times[k].arrive })), from: l.from!, to: l.to! };
      });
      d.saveFile(`${c.name.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'trip'}.gpx`, tripGpx(c.name, gl), 'application/gpx+xml');
    }
    if (t.closest('#tpSave')) {
      const c = current(); if (!c) return;
      tripId = c.id;
      saveTrips([...loadTrips().filter((x) => x.id !== c.id), c]); fillSaved(); d.flash('Trip saved');
    }
    if (t.closest('#tpToPlans')) {
      const plans: SavedPlan[] = active().flatMap((i) => {
        const l = legs[i]; if (!l.route) return [];
        const { times } = stopTimes(l.route, departOf(i), l.stops);
        return l.stops.map((s, k) => ({ id: `${Date.now()}-${i}-${k}`, sig: s.sig, ref: s.ref, name: s.name, lat: s.ll[0], lon: s.ll[1], grid: s.grid ?? '', start: times[k].arrive.toISOString(), minutes: s.stayMin, modes: ['SSB', 'CW'], comment: `${s.sig} ${s.ref}${s.name ? ` · ${s.name.slice(0, 28)}` : ''}` }));
      });
      savePlans([...loadPlans().filter((p) => !plans.some((q) => q.ref === p.ref && q.start === p.start)), ...plans]);
      d.flash(`${plans.length} stop${plans.length === 1 ? '' : 's'} added to your activation plans`);
    }
  });
  $('tpPlan').addEventListener('change', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-tpstay]');
    if (s) { const [i, j] = idx(s.dataset.tpstay!); legs[i].stops[j].stayMin = Number(s.value); renderPlan(); }
  });
  $('tpRefs').addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.tpref');
    if (!row) return;
    const r = legs[cur].refs.find((x) => key(x) === row.dataset.k);
    if (!r) return;
    const onBox = (e.target as HTMLElement).tagName === 'INPUT' || !!(e.target as HTMLElement).closest('label');
    if (onBox) toggle(r); else map?.panTo(r.ll);
  });
  dlg.querySelectorAll<HTMLElement>('[data-tptab]').forEach((b) => b.addEventListener('click', () => {
    dlg.querySelectorAll('[data-tptab]').forEach((x) => x.classList.toggle('on', x === b));
    $('tpRefs').hidden = b.dataset.tptab !== 'refs';
    $('tpPlan').hidden = b.dataset.tptab !== 'plan';
  }));
  dlg.querySelectorAll<HTMLElement>('[data-tpleg]').forEach((b) => b.addEventListener('click', () => selectLeg(Number(b.dataset.tpleg))));
  $('tpGo').addEventListener('click', () => void find());
  $('tpTo').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void find(); } });
  $('tpCorr').addEventListener('change', () => { for (const i of active()) void findRefs(i); });
  dlg.querySelectorAll('[data-tpprog]').forEach((c) => c.addEventListener('change', () => { for (const i of active()) void findRefs(i); }));
  $('tpNewOnly').addEventListener('change', draw);
  $('tpRound').addEventListener('change', () => {
    if (round() && legs[0].route && !legs[1].route) { if (same()) legs[1].vias = legs[0].vias.slice().reverse(); void routeLeg(1); }
    if (!round()) cur = 0;
    setStatus(); draw(); syncLegUi();
  });
  $('tpSame').addEventListener('change', () => {
    if (same() && round()) { legs[1].vias = legs[0].vias.slice().reverse(); void routeLeg(1); }
  });
  $('tpResetRoute').addEventListener('click', () => { legs[cur].vias = []; void viasChanged(); });
  for (const id of ['tpDate', 'tpTime', 'tpRDate', 'tpRTime']) $(id).addEventListener('change', renderPlan);
  $('tpDate').addEventListener('change', () => { // keep the way back on or after the way there
    if ($<HTMLInputElement>('tpRDate').value < $<HTMLInputElement>('tpDate').value) { $<HTMLInputElement>('tpRDate').value = $<HTMLInputElement>('tpDate').value; renderPlan(); }
  });

  function fillSaved() {
    const all = loadTrips();
    const sel = $<HTMLSelectElement>('tpSaved');
    sel.innerHTML = `<option value="">Saved trips (${all.length})</option>` + all.slice().reverse().map((t) => { const l = tripLegs(t); return `<option value="${esc(t.id)}">${esc(l[0] ? new Date(l[0].depart).toLocaleDateString() : '')} · ${esc(t.name)} (${l.reduce((a, x) => a + x.stops.length, 0)})</option>`; }).join('');
    sel.hidden = !all.length;
  }
  $<HTMLSelectElement>('tpSaved').addEventListener('change', (e) => {
    const t = loadTrips().find((x) => x.id === (e.target as HTMLSelectElement).value);
    if (!t) return;
    const tl = tripLegs(t);
    if (!tl.length) return;
    tripId = t.id;
    legs = [newLeg(), newLeg()];
    tl.forEach((l, i) => { legs[i].from = l.from; legs[i].to = l.to; legs[i].vias = l.vias ?? []; legs[i].stops = l.stops.slice(); });
    $<HTMLInputElement>('tpRound').checked = tl.length > 1;
    $<HTMLInputElement>('tpSame').checked = t.sameWayBack ?? true;
    $<HTMLInputElement>('tpFrom').value = tl[0].from.name; $<HTMLInputElement>('tpTo').value = tl[0].to.name;
    const d0 = new Date(tl[0].depart);
    $<HTMLInputElement>('tpDate').value = isoDay(d0); $<HTMLInputElement>('tpTime').value = hm(d0);
    if (tl[1]) { const d1 = new Date(tl[1].depart); $<HTMLInputElement>('tpRDate').value = isoDay(d1); $<HTMLInputElement>('tpRTime').value = hm(d1); }
    dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]').forEach((c) => { c.checked = t.programs.includes(c.dataset.tpprog!); });
    ensureMap(); fitDone = false; cur = 0; syncLegUi();
    // Fresh routes and references; the saved shaping and stops are kept.
    void Promise.all(active().map((i) => routeLeg(i)));
    dlg.querySelector<HTMLElement>('[data-tptab="plan"]')?.click();
  });

  return {
    open() {
      if (!$<HTMLInputElement>('tpDate').value) {
        const n = new Date(); n.setDate(n.getDate() + 1); $<HTMLInputElement>('tpDate').value = isoDay(n);
        const r = new Date(n); r.setDate(r.getDate() + 2); $<HTMLInputElement>('tpRDate').value = isoDay(r);
      }
      $('tpUnit').textContent = `${d.km() ? 'km' : 'miles'} of the road`;
      fillSaved(); syncLegUi();
      dlg.showModal();
      setTimeout(ensureMap, 50);
    },
  };
}
