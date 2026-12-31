// Trip planner window: from home (or anywhere) to a destination and, for a round trip, back again. Each way has its
// own route, which you can reshape by clicking the line to add a point and dragging it; the references you could
// activate along each way show on the map and in a list. Pick the ones you want, see when you'd be at each, then
// schedule them, save them as activation plans, and export to Google Maps or GPX.
import type * as L from 'leaflet';
import { Lf } from '../leafletlazy';
import { addBasemap } from '../basemap';
import { gridToLatLon } from '../geo';
import type { TripSchedEntry } from '../plan';
import {
  corridorBoxes, googleMapsLinks, insertVia, legWaypoints, loadTrips, neighbours, osrmUrl, refsAlong, routeFromOsrm, saveTrips,
  stopTimes, orderedWaypoints, type Night, tripGpx, tripLegs, circleBox, refsNear, stayDays, stayTimes, moveStop, placeOnRoute, kmBetween,
  groupStops, groupStay, snapToStop, dayTimes, estimateLegs, legsFromOsrm, bestOrder, type DayLeg, type DayPlan,
  type LatLon, type Route, type SavedTrip, type StayStop, type TripRef, type TripStop, type TimedStop, tripSched,
} from '../trip';
import { icon } from './icons';

const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
import { TRIP_PROGRAMS, progLabel } from '../tripprogs';
const PROG_COLORS: Record<string, string> = {
  POTA: '#3ddc97', SOTA: '#f4a261', WWFF: '#5aa9ff', WWBOTA: '#c77dff', LLOTA: '#4cc9f0', HEMA: '#e9c46a', GMA: '#ff8fab',
  HOTA: '#b5838d', PARC: '#80ed99', Towers: '#8b5a2b', WLOTA: '#2e86c1', ARLHS: '#5c80cc', WCA: '#f58545', PPOTA: '#dba53f', IOTA: '#48cae4',
};
const LEG_COLORS = ['#4cc9f0', '#c77dff'];
const LEG_NAMES = ['Going', 'Coming back'];

export interface TripDeps {
  getJson: (url: string) => Promise<unknown>;
  myGrid: () => string;
  myCall: () => string;
  km: () => boolean;
  /** A custom raster tile address from Settings, or '' for the default map. */
  tileUrl: () => string;
  /** References you've activated before (sig|ref), to mark new ones. */
  activated: () => Set<string>;
  /** Your alerts already posted (sig|ref|yyyy-mm-dd), from Spothole. */
  postedAlerts: (call: string) => Promise<Set<string>>;
  saveFile: (name: string, text: string, mime: string) => void;
  openUrl: (url: string) => void;
  /** The activation planner for a park; `at` is where you'll set up, if you moved it. */
  openPlanner: (sig: string, ref: string, at?: LatLon) => void;
  flash: (msg: string, bad?: boolean) => void;
  /** Download the map tiles along these points for use without a connection. */
  /** Save the map along a route and around places, for use without signal (OpenFreeMap). */
  saveOffline?: (name: string, places: LatLon[], until: Date) => void;
}

interface Place { ll: LatLon; name: string }
interface Leg { from: Place | null; to: Place | null; vias: LatLon[]; route: Route | null; refs: TripRef[]; stops: TripStop[]; failed: number; busy: boolean; /** Nights on the way (several travel days). */ nights: Night[] }
const newLeg = (): Leg => ({ from: null, to: null, vias: [], route: null, refs: [], stops: [], failed: 0, busy: false, nights: [] });

export function initTripPlanner(d: TripDeps) {
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgTrip';
  dlg.innerHTML = `<form method="dialog">
    <div class="sumhead tphead"><h2>${icon('map')} Plan a trip</h2>
      <select id="tpSaved" class="sm" aria-label="Saved trips" title="Open a saved trip to view or change it"></select>
      <input id="tpName" class="sm" placeholder="Trip name" size="22" maxlength="80" aria-label="Trip name" />
      <button type="button" class="sm" id="tpSaveTop" title="Save this trip (a trip you opened is updated)">${icon('save')} Save</button>
      <label class="tpactive" title="An Active trip's activations show in Schedules, where you can post them"><span><input type="checkbox" id="tpActive" /> Active</span></label>
      <button type="button" class="sm" id="tpDelete" title="Delete this saved trip" hidden>Delete</button>
      <button type="button" class="sm" id="tpNew" title="Start a new trip">New</button>
      <span class="spacer"></span><button value="close" class="sm">Close</button></div>
    <div class="tprows" id="tpGoRows">
      <div class="plform tprow"><b class="tprowlbl">Going</b>
        <label>From <input id="tpFrom" placeholder="Home" size="14" /></label>
        <label>To <span class="tptoslot" id="tpGoTo0"><input id="tpTo" placeholder="Town, address or grid" size="20" /></span></label>
        <label>Leaving <input id="tpDate" type="date" /></label>
        <label>at <input id="tpTime" type="time" value="08:00" /></label>
      </div>
      <div id="tpGoExtra"></div><span id="tpPark" hidden></span>
      <div class="row tprowtools"><button type="button" class="sm" id="tpAddGo" title="End this travel day here: the next row starts where this one ends">+ Add stop</button>
        <label class="tpround"><span><input type="checkbox" id="tpRound" checked /> Round trip</span></label></div>
    </div>
    <div class="tprows tpret" id="tpBackRows">
      <div class="plform tprow"><b class="tprowlbl">Coming back</b>
        <label>From <span class="tpfromtxt" id="tpBackFrom">your destination</span></label>
        <label>To <span class="tptoslot" id="tpBackTo0"></span></label>
        <label>Leaving <input id="tpRDate" type="date" /></label>
        <label>at <input id="tpRTime" type="time" value="09:00" /></label>
      </div>
      <div id="tpBackExtra"></div>
      <div class="row tprowtools"><button type="button" class="sm" id="tpAddBack" title="Split the way back into travel days: a night somewhere on the way">+ Add stop</button></div>
    </div>
    <div class="plform">
      <label>Within <select id="tpCorr"><option value="5">5</option><option value="10" selected>10</option><option value="20">20</option><option value="40">40</option></select></label>
      <span class="hint" id="tpUnit">km of the road</span>
      <details class="tpprogs" id="tpProgs"><summary class="btn sm" id="tpProgLbl">POTA, SOTA</summary>
        <div class="tpproglist">
          <div class="row"><button type="button" class="sm" id="tpProgAll">Select all</button><button type="button" class="sm" id="tpProgNone">Deselect all</button></div>
          ${TRIP_PROGRAMS.map((p) => `<label><input type="checkbox" data-tpprog="${p}" ${p === 'POTA' || p === 'SOTA' ? 'checked' : ''}/> <span class="tpdot" style="background:${PROG_COLORS[p]}"></span>${p}</label>`).join('')}
        </div>
      </details>
      <label><span><input type="checkbox" id="tpNewOnly" /> Only ones I haven't activated</span></label>
      <button type="button" class="sm primary" id="tpGo">Find references</button>
    </div>
    <p class="hint" id="tpStatus">Pick where you're going. Routes come from OpenStreetMap (OSRM); references from Spothole.</p>
    <div class="tpbody">
      <div class="tpmapwrap">
        <div class="tplegs" id="tpLegs">
          <button type="button" class="sm on" data-tpleg="0"></button>
          <button type="button" class="sm" data-tpleg="1"></button>
          <button type="button" class="sm" data-tpleg="2" title="References near your destination, for the days you're there"></button>
          <label class="tpradius">Within <select id="tpRadius"><option value="10">10</option><option value="25" selected>25</option><option value="50">50</option><option value="75">75</option></select> <span class="tpru">mi</span></label>
          <label class="tpsame"><span><input type="checkbox" id="tpSame" checked /> Same way back</span></label>
          <button type="button" class="sm" id="tpResetRoute" title="Remove the points you added to this way">Reset route</button>
        </div>
        <div id="tpMap" class="tpmap"></div>
        <p class="hint tpmaphint">Drag the route onto another road to change it. Click a reference to add it; drag a picked one to where you'll set up. Drag a route point to move it, click it to remove it.</p>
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
  // Days at the destination: references in a circle around it, and the stops picked, each on a day.
  const stay: { refs: TripRef[]; stops: StayStop[]; busy: boolean; failed: boolean } = { refs: [], stops: [], busy: false, failed: false };
  // Days driven as a loop (from where you're staying, stop to stop in your order, and back): the setting per day, and
  // the drive times (OSRM, or an estimate until it answers).
  let dayPlans: Record<string, DayPlan> = {};
  const dayLegs: Record<string, { key: string; legs: DayLeg[]; estimated: boolean }> = {};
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
  const radiusKm = () => { const v = Number($<HTMLSelectElement>('tpRadius').value); return d.km() ? v : v * 1.609; };
  const destName = () => (legs[0].to?.name ?? 'destination').split(',')[0];
  const arriveOut = () => (legs[0].route ? stopTimes(legs[0].route, departOf(0), legs[0].stops, legs[0].nights).arriveDest : null);
  /** The days you're at the destination (arrival day to the day you head back), when that's more than the one day. */
  const days = () => { const a = arriveOut(); return round() && a ? stayDays(a, departOf(1)) : []; };
  const hasStay = () => days().length >= 2;
  const dur = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return `${h ? `${h} h ` : ''}${m} min`; };

  function ensureMap() {
    if (map) { map.invalidateSize(); return; }
    map = Lf().map($('tpMap'), { zoomControl: true }).setView([39, -98], 4);
    addBasemap(map, d.tileUrl(), 16);
    layer = Lf().layerGroup().addTo(map);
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
    const res = (await d.getJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(t)}&format=json&limit=1&addressdetails=1`)) as { lat: string; lon: string; display_name: string; class?: string; address?: { house_number?: string } }[];
    if (!res?.length) throw new Error(`Couldn't find "${t}". Try a town, a full address, a grid square, or "lat, lon".`);
    const r = res[0];
    // The label is what you typed (shortened), not the map's wording for it.
    const name = t.length > 40 ? `${t.slice(0, 38)}…` : t;
    // OpenStreetMap often knows a street but not its house numbers, and then gives a point somewhere along the street.
    if (/^\s*\d+\s+\S/.test(t) && !r.address?.house_number) {
      approxNote = `Couldn't find that exact address, only ${r.display_name.split(',').slice(0, 2).join(',')}. Drag the ${fallbackHome ? 'start' : 'destination'} on the map to the right spot.`;
    }
    return { ll: [Number(r.lat), Number(r.lon)], name };
  }

  let approxNote = '';
  async function find() {
    approxNote = '';
    try {
      ensureMap();
      setStatus('Finding the places…');
      // A place whose text you haven't changed keeps its spot (including one you dragged to the exact place).
      const unchanged = (pl: Place | null, v: string) => !!pl && v.trim() !== '' && v.trim() === pl.name;
      const fromText = $<HTMLInputElement>('tpFrom').value, toText = $<HTMLInputElement>('tpTo').value;
      const from = unchanged(legs[0].from, fromText) ? legs[0].from! : (!fromText.trim() && legs[0].from?.name === 'Home') ? legs[0].from : await resolve(fromText, true);
      const to = unchanged(legs[0].to, toText) ? legs[0].to! : await resolve(toText, false);
      const moved = (a: Place | null, b: Place) => !a || a.ll[0] !== b.ll[0] || a.ll[1] !== b.ll[1];
      // New places: start the routes afresh (keep shaping and stops when only the date or programs changed).
      if (moved(legs[0].from, from) || moved(legs[0].to, to)) {
        // New start or destination: fresh routes (the old shaping points no longer apply). Stops you picked are kept
        // if they're still near the new roads or the new destination; the rest are taken off, with a note.
        const keep = [legs[0].stops, legs[1].stops], keepN = [legs[0].nights, legs[1].nights];
        legs = [newLeg(), newLeg()];
        legs[0].stops = keep[0]; legs[1].stops = keep[1];
        legs[0].nights = keepN[0]; legs[1].nights = keepN[1]; // the travel days you set up stay
        stay.refs = [];
        if (cur === 2) cur = 0;
      }
      legs[0].from = from; legs[0].to = to;
      legs[1].from = to; legs[1].to = from;
      if (same()) legs[1].vias = legs[0].vias.slice().reverse();
      fitDone = false;
      if (!round()) cur = 0;
      await Promise.all(active().map((i) => routeLeg(i)));
      await findStay();
      if (approxNote) { d.flash(approxNote, true); setStatus(); $('tpStatus').textContent = `${approxNote} ${$('tpStatus').textContent}`; }
    } catch (e) { setStatus((e as Error).message); }
  }

  async function findStay() {
    const c = legs[0].to?.ll;
    if (!c || !round()) return;
    const p = progs();
    if (!p.length) return;
    stay.busy = true; setStatus();
    try {
      const raw = await d.getJson(`https://spothole.app/api/v3/refs?bbox=${circleBox(c, radiusKm()).map((v) => v.toFixed(4)).join(',')}&activity=${encodeURIComponent(p.join(','))}`);
      stay.refs = refsNear(Array.isArray(raw) ? raw : [], c, radiusKm(), p);
      stay.failed = false;
    } catch { stay.failed = true; }
    // Keep picked stops that are still inside the circle.
    const before = stay.stops.length;
    stay.stops = stay.stops.flatMap((s) => {
      if (s.refLl) { const km = kmBetween(c, s.ll); return km <= radiusKm() * 1.5 ? [{ ...s, offKm: km }] : []; }
      const r = stay.refs.find((x) => key(x) === key(s));
      return r ? [{ ...s, ...r, stayMin: s.stayMin, day: s.day, time: s.time }] : [];
    });
    const lost = before - stay.stops.length;
    if (lost > 0 && !stay.failed) d.flash(`${lost} stop${lost === 1 ? ' is' : 's are'} no longer near ${destName()} and ${lost === 1 ? 'was' : 'were'} taken off`, true);
    stay.busy = false;
    setStatus(); draw();
  }

  /** Route one way through its via points, then look for references along it. */
  async function routeLeg(i: number) {
    const leg = legs[i];
    if (!leg.from || !leg.to) return;
    leg.busy = true; setStatus();
    try {
      leg.route = routeFromOsrm(await d.getJson(osrmUrl([leg.from.ll, ...orderedWaypoints(leg.from.ll, leg.vias, leg.nights), leg.to.ll])));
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
    leg.stops = leg.stops.flatMap((s) => {
      // A stop you moved keeps its spot (if that's still near the road); others follow the reference.
      if (s.refLl) { const p = placeOnRoute(leg.route!, s.ll); return p.offKm <= corrKm() * 1.5 ? [{ ...s, alongKm: p.alongKm, offKm: p.offKm }] : []; }
      const r = leg.refs.find((x) => key(x) === key(s));
      return r ? [{ ...r, stayMin: s.stayMin }] : [];
    }).sort((a, b) => a.alongKm - b.alongKm);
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
    if (hasStay()) parts.push(stay.busy ? `At ${destName()}: working…` : stay.failed ? `At ${destName()}: couldn't search` : `At ${destName()}: ${stay.refs.length} reference${stay.refs.length === 1 ? '' : 's'} within ${$<HTMLSelectElement>('tpRadius').value} ${d.km() ? 'km' : 'mi'} for ${days().length} days`);
    if (parts.length) $('tpStatus').textContent = `${parts.join(' · ')}. Along the road: within ${$<HTMLSelectElement>('tpCorr').value} ${d.km() ? 'km' : 'mi'}.`;
  }

  async function refreshPosted() {
    if (!d.myCall()) return;
    try { posted = await d.postedAlerts(d.myCall()); renderPlan(); } catch { /* offline */ }
  }

  let stayFit = false;
  /**
   * A picked stop on the map: a ring you can drag to where you'll actually set up (a national forest, say, has one
   * point for a big area). If it's been moved, a dashed line goes back to the reference's own point.
   */
  /**
   * A site on the map (one picked stop, or several activated together): a ring you can drag to where you'll set up.
   * Dropped within half a kilometre of another picked stop, it snaps onto that spot and they become one site. If it's
   * been moved, a dashed line goes back to each reference's own point.
   */
  function siteMarker(list: TripStop[], where: string, moved: (ll: LatLon) => void, click: () => void) {
    if (!layer) return;
    const s = list[0];
    for (const m of list) if (m.refLl) {
      const c = PROG_COLORS[m.sig] ?? '#ccc';
      Lf().polyline([m.refLl, m.ll], { color: c, weight: 2, dashArray: '3 5', opacity: 0.8, interactive: false }).addTo(layer);
      Lf().circleMarker(m.refLl, { radius: 4, color: c, weight: 2, fillOpacity: 0, interactive: false }).addTo(layer);
    }
    const fill = list.length > 1 ? `conic-gradient(${list.map((m, k) => `${PROG_COLORS[m.sig] ?? '#ccc'} ${(k / list.length) * 360}deg ${((k + 1) / list.length) * 360}deg`).join(',')})` : PROG_COLORS[s.sig] ?? '#ccc';
    Lf().marker(s.ll, { draggable: true, icon: Lf().divIcon({ className: 'tpstopmk', iconSize: [18, 18], html: `<i style="background:${fill}">${list.length > 1 ? `<b>${list.length}</b>` : ''}</i>` }) })
      .bindTooltip(`${list.map((m) => `${esc(m.ref)} ${esc(m.name)} (${m.sig})`).join('<br>')}<br>${where}${list.length > 1 ? ` · activated together (${list.length}-fer)` : ''}${s.refLl ? ` · moved ${dist(kmBetween(s.refLl, s.ll))} from the reference's point` : ''}<br><i>Drag to where you'll set up${list.length > 1 ? '' : '; click to take it off the trip'}</i>`)
      .on('dragend', (e) => { lastDrop = Date.now(); const p = (e.target as L.Marker).getLatLng(); moved([p.lat, p.lng]); })
      // Dropping one marker onto another would "click" the one underneath: ignore clicks just after a drop.
      .on('click', () => { if (Date.now() - lastDrop > 500) click(); })
      .addTo(layer);
  }
  let lastDrop = 0;
  const circleCorners = (c: LatLon): LatLon[] => { const b = circleBox(c, radiusKm()); return [[b[1], b[0]], [b[3], b[2]]]; };
  const visibleStay = () => { const act = d.activated(); const newOnly = $<HTMLInputElement>('tpNewOnly').checked; return stay.refs.filter((r) => !newOnly || !act.has(key(r))); };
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
      Lf().polyline(line, { color: LEG_COLORS[i], weight: mine ? 5 : 3, opacity: mine ? 0.9 : 0.45, dashArray: mine ? undefined : '6 6', interactive: false }).addTo(layer);
      if (!mine) continue;
      // A wide invisible line on top makes the route easy to grab: press on it and drag to another road.
      Lf().polyline(line, { color: '#000', weight: 18, opacity: 0, className: 'tpclick' }).on('mousedown', (e: L.LeafletMouseEvent) => startRouteDrag(i, e)).addTo(layer);
      for (const n of leg.nights) Lf().marker(n.ll, { icon: Lf().divIcon({ className: 'tpnightpin', html: '🛏', iconSize: [22, 22] }), interactive: true }).bindTooltip(`Night at ${esc(n.name)}`).addTo(layer);
      leg.vias.forEach((v, j) => {
        Lf().marker(v, { draggable: true, icon: Lf().divIcon({ className: `tpvia tpvia${i}`, iconSize: [16, 16], html: '' }), title: 'Drag to change the road; click to remove' })
          .on('dragend', (e) => { const p = (e.target as L.Marker).getLatLng(); leg.vias[j] = [p.lat, p.lng]; void viasChanged(); })
          .on('click', () => { leg.vias.splice(j, 1); void viasChanged(); })
          .addTo(layer!);
      });
    }
    // Start and destination: drag either to the exact spot (the search often only finds the street or the town).
    for (const [which, label] of [['from', 'Start'], ['to', round() ? 'Turn around' : 'End']] as const) {
      const pl = legs[0][which];
      if (!pl) continue;
      Lf().marker(pl.ll, { draggable: true, icon: Lf().divIcon({ className: 'tpend', iconSize: [18, 18], html: '' }), title: 'Drag to the exact spot' })
        .bindTooltip(`${label}: ${esc(pl.name)}`, { permanent: true, direction: 'right', className: 'tplabel' })
        .on('dragend', (e) => { const p = (e.target as L.Marker).getLatLng(); void moveEnd(which, [p.lat, p.lng]); })
        .addTo(layer);
    }
    const act = d.activated();
    if (cur === 2) {
      const c = legs[0].to?.ll;
      if (c) { Lf().circle(c, { radius: radiusKm() * 1000, color: '#e9c46a', weight: 2, fillOpacity: 0.05, dashArray: '4 6', interactive: false }).addTo(layer); bounds.push(...circleCorners(c)); }
      for (const r of visibleStay()) {
        if (stay.stops.some((s) => key(s) === key(r))) continue;
        const c2 = PROG_COLORS[r.sig] ?? '#ccc';
        const mk = Lf().circleMarker(r.ll, { radius: 5, color: c2, weight: 1, fillColor: c2, fillOpacity: 0.9 })
          .bindTooltip(`${esc(r.ref)} ${esc(r.name)}<br>${r.sig} · ${dist(r.offKm)} from ${esc(destName())}${act.has(key(r)) ? '' : ' · new to you'}`)
          .on('click', () => toggleStay(r)).addTo(layer);
        markers.set(key(r), mk);
      }
      for (const g of groupStay(stay.stops)) {
        const members = g.map((j) => stay.stops[j]);
        siteMarker(members, `${dist(members[0].offKm)} from ${esc(destName())}`, (ll) => {
          const others = stay.stops.filter((_, j) => !g.includes(j));
          const snap = snapToStop(ll, others);
          const target = snap ? others.find((o) => o.ll === snap) : undefined;
          for (const j of g) {
            stay.stops[j] = moveStop(stay.stops[j], snap ?? ll, null, legs[0].to?.ll);
            if (target) { stay.stops[j].day = target.day; stay.stops[j].time = target.time; } // together: same day and time
          }
          if (target) { const mx = Math.max(target.stayMin, ...g.map((j) => stay.stops[j].stayMin)); for (const st of stay.stops) if (st.ll === target.ll && st.day === target.day && st.time === target.time) st.stayMin = mx; d.flash(`Activating ${[...members.map((m) => m.ref), target.ref].join(' + ')} together`); }
          sortStay(); draw();
        }, () => { if (members.length === 1) toggleStay(members[0]); });
      }
      if (!fitDone || stayFit) { map.fitBounds(Lf().latLngBounds(bounds).pad(0.05)); fitDone = true; stayFit = false; }
      renderRefs(); renderPlan(); syncLegUi();
      return;
    }
    const leg = legs[cur];
    for (const r of visibleRefs(leg)) {
      if (leg.stops.some((s) => key(s) === key(r))) continue; // picked ones are drawn below, where you'll set up
      const other = round() && legs[1 - cur].stops.some((s) => key(s) === key(r));
      const c = PROG_COLORS[r.sig] ?? '#ccc';
      const mk = Lf().circleMarker(r.ll, { radius: 5, color: c, weight: 1, fillColor: c, fillOpacity: 0.9 })
        .bindTooltip(`${esc(r.ref)} ${esc(r.name)}<br>${r.sig} · ${dist(r.alongKm)} along, ${dist(r.offKm)} off the road${act.has(key(r)) ? '' : ' · new to you'}${other ? ` · already on the ${LEG_NAMES[1 - cur].toLowerCase()} list` : ''}`)
        .on('click', () => toggle(r)).addTo(layer);
      markers.set(key(r), mk);
    }
    for (const g of groupStops(leg.stops)) {
      const members = g.map((j) => leg.stops[j]);
      siteMarker(members, `${dist(members[0].alongKm)} along, ${dist(members[0].offKm)} off the road`, (ll) => {
        const others = leg.stops.filter((_, j) => !g.includes(j));
        const snap = snapToStop(ll, others);
        for (const j of g) leg.stops[j] = moveStop(leg.stops[j], snap ?? ll, leg.route, undefined);
        if (snap) d.flash(`Activating ${[...members, ...others.filter((o) => o.ll === snap)].map((m) => m.ref).join(' + ')} together`);
        leg.stops.sort((a, b) => a.alongKm - b.alongKm); draw();
      }, () => { if (members.length === 1) toggle(members[0]); });
    }
    if (bounds.length && !fitDone) { map.fitBounds(Lf().latLngBounds(bounds).pad(0.08)); fitDone = true; }
    renderRefs(); renderPlan(); syncLegUi();
  }

  /** The start or destination dragged to the exact spot: both ways and the days there follow. */
  async function moveEnd(which: 'from' | 'to', ll: LatLon) {
    const pl = legs[0][which];
    if (!pl) return;
    const moved = { ...pl, ll };
    legs[0][which] = moved;
    legs[1][which === 'from' ? 'to' : 'from'] = moved;
    await Promise.all(active().map((i) => routeLeg(i)));
    if (which === 'to') await findStay();
  }

  /**
   * Press on the route and drag: a point follows the pointer, with a dashed line from the fixed points either side,
   * and where you let go the route is worked out again through it. A press without a drag changes nothing.
   */
  function startRouteDrag(i: number, e: L.LeafletMouseEvent) {
    const leg = legs[i];
    if (!map || !layer || !leg.route || !leg.from || !leg.to) return;
    Lf().DomEvent.stop(e);
    e.originalEvent?.preventDefault();
    const m = map, lay = layer, route = leg.route;
    const press: LatLon = [e.latlng.lat, e.latlng.lng];
    const pressPx = m.latLngToContainerPoint(e.latlng);
    const [prev, next] = neighbours(route, [leg.from.ll, leg.to.ll], leg.vias, press);
    const band = Lf().polyline([prev, press, next], { color: LEG_COLORS[i], weight: 3, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(lay);
    const dot = Lf().marker(press, { interactive: false, icon: Lf().divIcon({ className: `tpvia tpvia${i} tpdragging`, iconSize: [16, 16], html: '' }) }).addTo(lay);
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
    draw();
  }

  /** A new stop at the destination goes on the first full day there (or the arrival day if you get in by early afternoon). */
  function toggleStay(r: TripRef) {
    const i = stay.stops.findIndex((s) => key(s) === key(r));
    if (i >= 0) stay.stops.splice(i, 1);
    else {
      const ds = days(), a = arriveOut();
      const day = ds.length > 1 && a && a.getHours() >= 14 ? ds[1] : ds[0];
      // On the day you arrive: half an hour after you get there (to the next quarter hour), not before.
      let time = '09:00';
      if (a && day === ds[0]) { const t = new Date(Math.ceil((a.getTime() + 30 * 60_000) / 900_000) * 900_000); const at = hm(t); if (at > time) time = at; }
      stay.stops.push({ ...r, stayMin: r.sig === 'SOTA' ? 120 : 60, day, time });
      openStops.add(stopKey(2, r as TripStop));
      sortStay();
    }
    draw();
  }
  // By day; on a looped day in your order, otherwise by start time.
  const sortStay = () => stay.stops.sort((a, b) => a.day.localeCompare(b.day) || (dayPlan(a.day).routed ? 0 : a.time.localeCompare(b.time)));
  /** A day's loop setting: on unless you turned it off; leaving at 8:00, or half an hour after you arrive. */
  function dayPlan(day: string): DayPlan {
    if (!dayPlans[day]) {
      let start = '08:00';
      const a = arriveOut();
      if (a && isoDay(a) === day) { const t = new Date(Math.ceil((a.getTime() + 30 * 60_000) / 900_000) * 900_000); start = hm(t) > start ? hm(t) : start; }
      dayPlans[day] = { routed: true, start };
    }
    return dayPlans[day];
  }
  const dayIdx = (day: string) => stay.stops.map((s, j) => ({ s, j })).filter((x) => x.s.day === day).map((x) => x.j);
  /** Drive times for a looped day: an estimate straight away, then OpenStreetMap's (OSRM) when it answers. */
  function legsFor(day: string): { legs: DayLeg[]; estimated: boolean } {
    const base = legs[0].to?.ll;
    const st = dayIdx(day).map((j) => stay.stops[j]);
    if (!base) return { legs: [], estimated: true };
    const k = [base, ...st.map((x) => x.ll)].map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');
    const c = dayLegs[day];
    if (c && c.key === k) return c;
    dayLegs[day] = { key: k, legs: estimateLegs(base, st), estimated: true };
    if (st.length) {
      d.getJson(osrmUrl([base, ...st.map((x) => x.ll), base])).then((j) => {
        if (dayLegs[day]?.key !== k) return;
        dayLegs[day] = { key: k, legs: legsFromOsrm(j), estimated: false };
        renderPlan();
      }).catch(() => { /* keep the estimate */ });
    }
    return dayLegs[day];
  }
  /** A day's times: through the loop, or each stop on its own (from where you're staying and back). */
  function dayCalc(day: string) {
    const ix = dayIdx(day);
    const p = dayPlan(day);
    if (!p.routed) return null;
    const l = legsFor(day);
    return { ix, ...dayTimes(new Date(`${day}T${p.start || '08:00'}`), ix.map((j) => stay.stops[j]), l.legs), estimated: l.estimated };
  }
  /** When a stop at the destination happens, whichever way its day is planned. */
  function stayTimesAt(j: number): { arrive: Date; leave: Date; driveMin: number } {
    const s = stay.stops[j];
    const c = dayCalc(s.day);
    if (c) { const t = c.times[c.ix.indexOf(j)]; if (t) return t; }
    return stayTimes(s);
  }


  function renderRefs() {
    if (cur === 2) {
      const act = d.activated();
      const list = visibleStay();
      $('tpNRefs').textContent = String(list.length);
      $('tpRefs').innerHTML = `<p class="hint tpleghead">At ${esc(destName())}: ${days().length} days, ${esc(days()[0])} to ${esc(days().at(-1) ?? '')}. Pick references, then set the day for each in My trip.</p>` + (list.length ? list.map((r) => {
        const chosen = stay.stops.some((s) => key(s) === key(r));
        return `<div class="tpref ${chosen ? 'on' : ''}" data-k="${esc(key(r))}">
          <label><input type="checkbox" ${chosen ? 'checked' : ''} aria-label="Add ${esc(r.ref)} to the trip" /></label>
          <span class="tpdot" style="background:${PROG_COLORS[r.sig] ?? '#ccc'}"></span>
          <span class="tpname"><b class="mono">${esc(r.ref)}</b> ${esc(r.name)}${act.has(key(r)) ? '' : ' <span class="newtag">new</span>'}<br><small class="hint">${r.sig} · ${dist(r.offKm)} from ${esc(destName())}</small></span>
        </div>`;
      }).join('') : `<p class="hint emptystate">${stay.busy ? 'Looking…' : 'No references in that circle: try a bigger one or more programs.'}</p>`);
      return;
    }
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

  // ---- My trip: collapsible sections (going, at the destination, coming back), one line per stop that opens for details ----
  const openSecs = new Set<string>(['0', '2', '1']);
  const openStops = new Set<string>();
  const stopKey = (i: number, s: TripStop) => `${i}|${key(s)}`;
  const stayOpts = (sel: number, list: number[]) => list.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${m < 60 ? `${m} min` : `${m / 60} h`}</option>`).join('');
  const dayLabel = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  /** Where the stop is set up: moved from the reference's point (with Reset), or a hint that it can be. */
  const movedHtml = (s: TripStop, ij: string) => s.refLl
    ? `<div class="tpmoved">${icon('pin')} Setting up ${dist(kmBetween(s.refLl, s.ll))} from the reference's point <button type="button" class="sm" data-tpshow="${ij}">Show</button> <button type="button" class="sm" data-tpreset="${ij}">Reset</button></div>`
    : `<div class="tpmoved hint"><button type="button" class="sm" data-tpshow="${ij}">${icon('pin')} Show on the map</button> drag it to where you'll set up (big areas like forests have one point)</div>`;

  /** One stop: a summary line (time, reference, name, badges) that opens to its settings and actions. */
  function stopHtml(i: number, j: number, s: TripStop, t: { arrive: Date; leave: Date }, meta: string, controls: string, warn = '', move = ''): string {
    const isPosted = posted.has(`${s.sig}|${s.ref}|${t.arrive.toISOString().slice(0, 10)}`);
    const k = stopKey(i, s);
    return `<details class="tpitem" data-open="${esc(k)}" ${openStops.has(k) ? 'open' : ''}>
      <summary><span class="tptime">${hm(t.arrive)}–${hm(t.leave)}</span><span class="tpdot" style="background:${PROG_COLORS[s.sig] ?? '#ccc'}"></span><b class="mono">${esc(s.ref)}</b><span class="tpnm">${esc(s.name)}</span>
        <span class="tpbadges">${warn ? `<span class="bad" title="${esc(warn)}">!</span>` : ''}${s.refLl ? `<span title="You moved where you'll set up">${icon('pin')}</span>` : ''}${isPosted ? '<span class="good" title="Scheduled">✓</span>' : ''}</span>${move}</summary>
      <div class="tpitembody">
        ${warn ? `<p class="bad">${esc(warn)}</p>` : ''}
        <div class="tpctl">${controls}</div>
        <p class="hint">${meta}</p>
        ${movedHtml(s, `${i}:${j}`)}
        <div class="tpstopact">
          ${isPosted ? '<span class="good">✓ Scheduled</span>' : ''}
<button type="button" class="sm" data-tpplan="${i}:${j}" title="Sun times, likely bands, frequencies and scheduling, in Schedules">Schedule</button>
          <span class="spacer"></span><button type="button" class="sm" data-tpdel="${i}:${j}">Remove</button>
        </div>
      </div>
    </details>`;
  }

  /** Several references activated together: one line for the site, opening to the shared settings and each reference. */
  function siteHtml(i: number, js: number[], list: TripStop[], t: { arrive: Date; leave: Date }, meta: string, controls: string, warn = '', move = ''): string {
    if (js.length === 1) return stopHtml(i, js[0], list[js[0]], t, meta, controls, warn, move);
    const ms = js.map((j) => list[j]);
    const k = `${i}|site|${ms.map(key).join('+')}`;
    const names = [...new Set(ms.map((m) => m.name))].join(' / ');
    const allPosted = ms.every((m) => posted.has(`${m.sig}|${m.ref}|${t.arrive.toISOString().slice(0, 10)}`));
    const ij = `${i}:${js.join(',')}`;
    return `<details class="tpitem tpsite" data-open="${esc(k)}" ${openStops.has(k) ? 'open' : ''}>
      <summary><span class="tptime">${hm(t.arrive)}–${hm(t.leave)}</span>${ms.map((m) => `<span class="tpdot" style="background:${PROG_COLORS[m.sig] ?? '#ccc'}"></span>`).join('')}<b class="mono">${ms.map((m) => esc(m.ref)).join(' + ')}</b><span class="tpnm">${esc(names)}</span>
        <span class="tpbadges"><span class="tpnfer" title="Activated together">${ms.length}-fer</span>${warn ? `<span class="bad" title="${esc(warn)}">!</span>` : ''}${ms.some((m) => m.refLl) ? `<span title="You moved where you'll set up">${icon('pin')}</span>` : ''}${allPosted ? '<span class="good" title="Scheduled">✓</span>' : ''}</span>${move}</summary>
      <div class="tpitembody">
        ${warn ? `<p class="bad">${esc(warn)}</p>` : ''}
        <div class="tpctl">${controls}</div>
        <p class="hint">${meta} · activated together, so the stay is the longest of theirs</p>
        ${ms.some((m) => m.refLl) ? `<div class="tpmoved">${icon('pin')} Setting up at your spot <button type="button" class="sm" data-tpshow="${i}:${js[0]}">Show</button> <button type="button" class="sm" data-tpreset="${ij}" title="Put each back on its reference's own point">Reset</button></div>` : `<div class="tpmoved hint"><button type="button" class="sm" data-tpshow="${i}:${js[0]}">${icon('pin')} Show on the map</button></div>`}
        ${js.map((j) => {
          const m = list[j];
          const isPosted = posted.has(`${m.sig}|${m.ref}|${t.arrive.toISOString().slice(0, 10)}`);
          return `<div class="tpmember"><span class="tpdot" style="background:${PROG_COLORS[m.sig] ?? '#ccc'}"></span><b class="mono">${esc(m.ref)}</b><span class="tpnm">${esc(m.name)} <span class="hint">${esc(m.sig)}</span></span>
            ${isPosted ? '<span class="good">✓</span>' : ''}
<button type="button" class="sm" data-tpplan="${i}:${j}">Schedule</button>
            <button type="button" class="sm" data-tpdel="${i}:${j}" aria-label="Take ${esc(m.ref)} off the trip">✕</button></div>`;
        }).join('')}
      </div>
    </details>`;
  }

  function section(id: string, color: string, title: string, sub: string, body: string): string {
    return `<details class="tpsec" data-sec="${id}" ${openSecs.has(id) ? 'open' : ''}>
      <summary><i class="tpline" style="background:${color}"></i><b>${esc(title)}</b><span class="hint">${esc(sub)}</span></summary>
      <div class="tpsecbody">${body}</div></details>`;
  }

  function legPlanHtml(i: number): string {
    const leg = legs[i];
    if (!leg.route || !leg.from || !leg.to) return '';
    const { times, arriveDest, nightTimes } = stopTimes(leg.route, departOf(i), leg.stops, leg.nights);
    // Sites and nights on the way, in time order.
    const items: { at: number; html: string }[] = groupStops(leg.stops).map((g) => { const s = leg.stops[g[0]]; return { at: times[g[0]].arrive.getTime(), html: siteHtml(i, g, leg.stops, times[g[0]], `${times[g[0]].driveMin} min drive from the last stop · ${dist(s.alongKm)} along, ${dist(s.offKm)} off the road`,
        `<label>Stay <select data-tpstay="${i}:${g.join(',')}">${stayOpts(Math.max(...g.map((j) => leg.stops[j].stayMin)), [15, 30, 45, 60, 90, 120, 180])}</select></label>`) }; });
    nightTimes.forEach((nt) => { const j = leg.nights.indexOf(nt.night); items.push({ at: nt.arrive.getTime() + 1, html: `<div class="tpnight"><span class="tptime">${hm(nt.arrive)}</span> 🛏 Night at <b>${esc(nt.night.name.split(',')[0])}</b>
      <label>set off <input type="time" data-tpnighttime="${i}:${j}" value="${esc(nt.night.leave)}" /></label> <span class="hint">${esc(dayLabel(isoDay(nt.leave)))}</span>
      <button type="button" class="mini" data-tpnightrm="${i}:${j}" aria-label="Remove this night" title="Remove this night">✕</button></div>` }); });
    items.sort((a, b) => a.at - b.at);
    const body = `<div class="tpendline"><span class="tptime">${hm(departOf(i))}</span> Leave ${esc(leg.from.name.split(',')[0])}</div>
      ${items.map((x) => x.html).join('')}
      ${leg.stops.length ? '' : `<p class="hint tpnone">No stops yet: pick references on ${round() ? `the ${LEG_NAMES[i]} map` : 'the map'}.</p>`}
      <div class="tpendline"><span class="tptime">${hm(arriveDest)}</span> Arrive ${esc(leg.to.name.split(',')[0])}${arriveDest.toDateString() !== departOf(i).toDateString() ? ` <span class="hint">(${esc(dayLabel(isoDay(arriveDest)))})</span>` : ''}</div>
      <div class="row tpactions"><button type="button" class="sm" data-tpgmaps="${i}">${icon('map')} Google Maps</button>
        <input class="sm" data-tpnightplace="${i}" placeholder="Town for a night on the way" size="18" aria-label="Where you'll stop for the night" />
        <button type="button" class="sm" data-tpnightadd="${i}" title="Split this way into travel days: a night here, setting off again the next morning">+ Night on the way</button></div>`;
    const sub = `${dayLabel(isoDay(departOf(i)))} · ${leg.stops.length} stop${leg.stops.length === 1 ? '' : 's'} · ${dur((arriveDest.getTime() - departOf(i).getTime()) / 1000)}`;
    return section(String(i), LEG_COLORS[i], round() ? LEG_NAMES[i] : `${leg.from.name.split(',')[0]} to ${leg.to.name.split(',')[0]}`, sub, body);
  }

  function stayPlanHtml(): string {
    if (!hasStay()) return '';
    const ds = days(), a = arriveOut(), back = departOf(1);
    const body = stay.stops.length ? ds.map((day) => {
      const list = stay.stops.map((s, j) => ({ s, j })).filter((x) => x.s.day === day);
      if (!list.length) return '';
      const p = dayPlan(day);
      const c = dayCalc(day);
      const dayOpts = (sel: string) => ds.map((x) => `<option value="${x}" ${x === sel ? 'selected' : ''}>${esc(dayLabel(x))}</option>`).join('');
      if (c) {
        // Driven as a loop: leave where you're staying, each site in your order, and back.
        const late = isoDay(back) === day && c.back > back ? 'You\'d get back after you\'re due to set off home' : '';
        const early = a && isoDay(a) === day && c.times[0] && c.times[0].arrive < a ? 'The first stop is before you arrive' : '';
        const groups = groupStops(c.ix.map((j) => stay.stops[j])).map((g) => g.map((k) => c.ix[k]));
        const prevName = (gi: number) => (gi ? stay.stops[groups[gi - 1][0]].ref : 'where you\'re staying');
        return `<div class="tpday"><div class="tpdayhead">
            <b>${esc(dayLabel(day))}</b>
            <label class="tploop" title="Plan this day as one drive: from where you're staying, to each stop in order, and back"><input type="checkbox" data-tproute="${day}" checked /> Stop to stop</label>
            <label class="tploop">leave <input type="time" data-tpdstart="${day}" value="${esc(p.start)}" /></label>
            <span class="spacer"></span><button type="button" class="sm" data-tpbest="${day}" title="Reorder to always drive on to the nearest stop">Best order</button><button type="button" class="sm" data-tpgday="${day}">${icon('map')} Google Maps</button></div>
          <div class="tpendline"><span class="tptime">${esc(p.start)}</span> Leave ${esc(destName())}${early ? ` <span class="bad">· ${esc(early)}</span>` : ''}</div>
          ${groups.map((g, gi) => {
            const s = stay.stops[g[0]], t = c.times[c.ix.indexOf(g[0])];
            const js = g.join(',');
            const move = `<span class="tpmove"><button type="button" class="sm" data-tpmv="up:${js}" ${gi ? '' : 'disabled'} aria-label="Earlier">↑</button><button type="button" class="sm" data-tpmv="down:${js}" ${gi < groups.length - 1 ? '' : 'disabled'} aria-label="Later">↓</button></span>`;
            return siteHtml(2, g, stay.stops, t, `${t.driveMin} min (${dist(t.driveKm)}) from ${esc(prevName(gi))}`,
              `<label>Day <select data-tpday="${js}">${dayOpts(s.day)}</select></label>
               <label>Stay <select data-tpstay="2:${js}">${stayOpts(Math.max(...g.map((j) => stay.stops[j].stayMin)), [15, 30, 45, 60, 90, 120, 180, 240])}</select></label>`, '', move);
          }).join('')}
          <div class="tpendline"><span class="tptime">${hm(c.back)}</span> Back at ${esc(destName())} <span class="hint">· ${dist(c.driveKm)}, ${dur(c.driveMin * 60)} of driving${c.estimated ? ' (estimated)' : ''}</span>${late ? ` <span class="bad">· ${esc(late)}</span>` : ''}</div>
        </div>`;
      }
      const sites = groupStay(stay.stops).filter((g) => stay.stops[g[0]].day === day);
      return `<div class="tpday"><div class="tpdayhead"><b>${esc(dayLabel(day))}</b>
          <label class="tploop" title="Plan this day as one drive: from where you're staying, to each stop in order, and back"><input type="checkbox" data-tproute="${day}" /> Stop to stop</label>
          <span class="hint">${list.length} stop${list.length === 1 ? '' : 's'}, each from where you're staying</span><span class="spacer"></span><button type="button" class="sm" data-tpgday="${day}">${icon('map')} Google Maps</button></div>
        ${sites.map((g) => {
          const s = stay.stops[g[0]];
          const stayMin = Math.max(...g.map((j) => stay.stops[j].stayMin));
          const t = stayTimes({ ...s, stayMin });
          const warn = a && t.arrive < a ? 'This is before you arrive' : t.leave > back ? 'This is after you set off home' : '';
          const js = g.join(',');
          return siteHtml(2, g, stay.stops, t, `${dist(s.offKm)} from ${esc(destName())}, about ${t.driveMin} min each way`,
            `<label>Day <select data-tpday="${js}">${dayOpts(s.day)}</select></label>
             <label>Start <input type="time" data-tptime="${js}" value="${esc(s.time)}" /></label>
             <label>Stay <select data-tpstay="2:${js}">${stayOpts(stayMin, [30, 45, 60, 90, 120, 180, 240])}</select></label>`, warn);
        }).join('')}</div>`;
    }).join('') : `<p class="hint tpnone">Open <b>At ${esc(destName())}</b> above the map to pick references near it.</p>`;
    return section('2', '#e9c46a', `At ${destName()}`, `${dayLabel(ds[0])} – ${dayLabel(ds[ds.length - 1])} · ${stay.stops.length} stop${stay.stops.length === 1 ? '' : 's'}`, body);
  }

  function renderPlan() {
    syncRows();
    const n = active().reduce((a, i) => a + legs[i].stops.length, 0) + (hasStay() ? stay.stops.length : 0);
    $('tpNStops').textContent = String(n);
    if (!legs[0].route) { $('tpPlan').innerHTML = '<p class="hint emptystate">Find a route first.</p>'; return; }
    const backEarly = round() && departOf(1) < departOf(0);
    const scroll = $('tpPlan').scrollTop;
    $('tpPlan').innerHTML = `<div class="tpplanbar"><button type="button" class="sm" id="tpExpand">Open all</button><button type="button" class="sm" id="tpCollapse">Close all</button></div>`
      + legPlanHtml(0) + stayPlanHtml() + (round() ? legPlanHtml(1) : '') + `
      ${backEarly ? '<p class="bad">Coming back is set before you leave: check the dates.</p>' : ''}
      <div class="row tpactions tpfooter">
        <button type="button" class="sm" id="tpGpx" title="A GPX file: the route and stops for a car GPS, a handheld GPS (Garmin) or a map app such as Gaia GPS, OsmAnd or CalTopo, which keep working without phone signal">Save for GPS (GPX)</button>
        ${d.saveOffline ? '<button type="button" class="sm" id="tpOffline" title="Download the map about 8 km around each stop, so it works where there\'s no phone signal">Save maps for offline</button>' : ''}
        <button type="button" class="sm" id="tpSave">${icon('save')} Save trip</button>
        <button type="button" class="sm" id="tpToPlans" ${n ? '' : 'disabled'} title="Makes the trip Active: its activations show in Schedules">Show in Schedules</button>
      </div>`;
    $('tpPlan').scrollTop = scroll;
  }
  // Remember what's open across redraws.
  dlg.addEventListener('toggle', (e) => {
    const el = e.target as HTMLDetailsElement;
    if (el.dataset.sec) { if (el.open) openSecs.add(el.dataset.sec); else openSecs.delete(el.dataset.sec); }
    if (el.dataset.open) { if (el.open) openStops.add(el.dataset.open); else openStops.delete(el.dataset.open); }
  }, true);

  function syncLegUi() {
    dlg.querySelectorAll<HTMLElement>('.tpret').forEach((e) => { e.hidden = !round(); });
    if (cur === 2 && !hasStay()) cur = 0;
    dlg.querySelectorAll<HTMLElement>('[data-tpleg], .tpsame').forEach((e) => { e.hidden = !round(); });
    dlg.querySelectorAll<HTMLElement>('[data-tpleg]').forEach((b) => {
      const i = Number(b.dataset.tpleg);
      b.classList.toggle('on', i === cur);
      if (i === 2) {
        b.hidden = !hasStay();
        const n = stay.stops.length;
        b.innerHTML = `<i class="tpline" style="background:#e9c46a"></i> At ${esc(destName())}${n ? ` <b>${n}</b>` : ''}`;
        return;
      }
      const n = legs[i].stops.length;
      b.innerHTML = `<i class="tpline" style="background:${LEG_COLORS[i]}"></i> ${LEG_NAMES[i]}${n ? ` <b>${n}</b>` : ''}`;
    });
    $('tpResetRoute').hidden = cur === 2 || !legs[cur].vias.length;
    (dlg.querySelector('.tpsame') as HTMLElement).hidden = !round() || cur === 2;
    (dlg.querySelector('.tpradius') as HTMLElement).hidden = cur !== 2;
    dlg.querySelector('.tpru')!.textContent = d.km() ? 'km' : 'mi';
  }
  function selectLeg(i: number) { if (i === 2) stayFit = true; cur = i; draw(); }

  /** A stop and its times: i = 0 going, 1 coming back, 2 at the destination. */
  function stopAt(i: number, j: number): { s: TripStop; t: { arrive: Date; leave: Date } } | null {
    if (i === 2) { const s = stay.stops[j]; return s ? { s, t: stayTimesAt(j) } : null; }
    const leg = legs[i];
    if (!leg.route || !leg.stops[j]) return null;
    return { s: leg.stops[j], t: stopTimes(leg.route, departOf(i), leg.stops, leg.nights).times[j] };
  }
  /** Every activation on the trip with its times, for Schedules; kept from the last save while routes are loading. */
  function schedNow(): TripSchedEntry[] | undefined {
    if (active().some((i) => legs[i].stops.length && !legs[i].route)) return loadTrips().find((x) => x.id === tripId)?.sched;
    const items: TimedStop[] = active().flatMap((i) => {
      const l = legs[i]; if (!l.route) return [];
      const { times } = stopTimes(l.route, departOf(i), l.stops, l.nights);
      return l.stops.map((s, k) => ({ stop: s, arrive: times[k].arrive, leave: times[k].leave, part: String(i) }));
    });
    if (hasStay()) items.push(...stay.stops.map((s, j) => { const t = stayTimesAt(j); return { stop: s, arrive: t.arrive, leave: t.leave, part: `2-${s.day}` }; }));
    return tripSched(items);
  }
  function current(): SavedTrip | null {
    const a = legs[0];
    if (!a.from || !a.to) return null;
    return {
      id: tripId || `${Date.now()}`, name: $<HTMLInputElement>('tpName').value.trim() || `${a.from.name} ${round() ? '↔' : 'to'} ${a.to.name.split(',')[0]}`, corridorKm: corrKm(), programs: progs(), sameWayBack: same(),
      legs: active().filter((i) => legs[i].from && legs[i].to).map((i) => ({ from: legs[i].from!, to: legs[i].to!, depart: departOf(i).toISOString(), vias: legs[i].vias, stops: legs[i].stops, ...(legs[i].nights.length ? { nights: legs[i].nights } : {}) })),
      active: $<HTMLInputElement>('tpActive').checked, sched: schedNow(),
      stay: hasStay() ? { radiusKm: radiusKm(), stops: stay.stops, days: dayPlans } : undefined,
    };
  }
  const idx = (v: string) => v.split(':').map(Number) as [number, number];
  /** "i:j" or "i:j1,j2" (a site) → the section and its stops. */
  const idxs = (v: string): [number, number[]] => { const [i, js] = v.split(':'); return [Number(i), js.split(',').map(Number)]; };

  $('tpPlan').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const del = t.closest<HTMLElement>('[data-tpdel]'), pl = t.closest<HTMLElement>('[data-tpplan]'), gm = t.closest<HTMLElement>('[data-tpgmaps]');
    if (del) { const [i, j] = idx(del.dataset.tpdel!); (i === 2 ? stay.stops : legs[i].stops).splice(j, 1); draw(); }
    if (pl) { const [i, j] = idx(pl.dataset.tpplan!); const st = stopAt(i, j); if (st) d.openPlanner(st.s.sig, st.s.ref, st.s.refLl ? st.s.ll : undefined); }
    if (t.closest('#tpExpand') || t.closest('#tpCollapse')) {
      const open = !!t.closest('#tpExpand');
      $('tpPlan').querySelectorAll<HTMLDetailsElement>('details').forEach((x) => { x.open = open; });
      return;
    }
    const mv = t.closest<HTMLElement>('[data-tpmv]'), best = t.closest<HTMLElement>('[data-tpbest]');
    if (mv) {
      e.preventDefault(); // don't open or close the line
      const [dir, list] = mv.dataset.tpmv!.split(':');
      const js = list.split(',').map(Number);
      const day = stay.stops[js[0]].day;
      const ix = dayIdx(day);
      const groups = groupStops(ix.map((j) => stay.stops[j])).map((g) => g.map((k) => stay.stops[ix[k]]));
      const gi = groups.findIndex((g) => g.includes(stay.stops[js[0]]));
      const to = dir === 'up' ? gi - 1 : gi + 1;
      if (gi >= 0 && to >= 0 && to < groups.length) {
        [groups[gi], groups[to]] = [groups[to], groups[gi]];
        stay.stops = [...stay.stops.filter((x) => x.day < day), ...groups.flat(), ...stay.stops.filter((x) => x.day > day)];
        renderPlan();
      }
      return;
    }
    if (best && legs[0].to) {
      const day = best.dataset.tpbest!;
      const ordered = bestOrder(legs[0].to.ll, dayIdx(day).map((j) => stay.stops[j]));
      stay.stops = [...stay.stops.filter((x) => x.day < day), ...ordered, ...stay.stops.filter((x) => x.day > day)];
      d.flash('Reordered: on to the nearest stop each time');
      renderPlan();
      return;
    }
    const rs = t.closest<HTMLElement>('[data-tpreset]'), sh = t.closest<HTMLElement>('[data-tpshow]');
    if (rs) {
      const [i, js] = idxs(rs.dataset.tpreset!);
      for (const j of js) {
        if (i === 2) { const st = stay.stops[j]; if (st?.refLl) stay.stops[j] = moveStop(st, st.refLl, null, legs[0].to?.ll); }
        else { const st = legs[i].stops[j]; if (st?.refLl) legs[i].stops[j] = moveStop(st, st.refLl, legs[i].route, undefined); }
      }
      if (i !== 2) legs[i].stops.sort((a, b) => a.alongKm - b.alongKm);
      draw();
    }
    if (sh) {
      const [i, j] = idx(sh.dataset.tpshow!);
      const st = stopAt(i, j);
      if (st) { if (cur !== i) { cur = i; draw(); } map?.setView(st.s.ll, Math.max(map.getZoom(), 12)); }
    }
    const gd = t.closest<HTMLElement>('[data-tpgday]');
    if (gd && legs[0].to) {
      const c = legs[0].to.ll;
      const list = stay.stops.filter((s) => s.day === gd.dataset.tpgday).map((s) => s.ll);
      googleMapsLinks(c, c, list).forEach((u, k) => setTimeout(() => d.openUrl(u), k * 400));
    }
    if (gm) {
      const leg = legs[Number(gm.dataset.tpgmaps)];
      if (!leg.route || !leg.from || !leg.to) return;
      // The via points go in too, so Google takes the same roads.
      const links = googleMapsLinks(leg.from.ll, leg.to.ll, legWaypoints(leg.route, leg.stops, [...leg.vias, ...leg.nights.map((n) => n.ll)]));
      if (links.length > 1) d.flash(`Google Maps takes 9 stops at a time: opening ${links.length} parts`);
      links.forEach((u, k) => setTimeout(() => d.openUrl(u), k * 400));
    }
    if (t.closest('#tpGpx')) {
      const c = current(); if (!c) return;
      const gl = active().filter((i) => legs[i].route).map((i) => {
        const l = legs[i]; const { times } = stopTimes(l.route!, departOf(i), l.stops, l.nights);
        return { name: `${LEG_NAMES[i]}: ${l.from!.name} to ${l.to!.name}`, route: l.route!, stops: l.stops.map((s, k) => ({ ...s, arrive: times[k].arrive })), from: l.from!, to: l.to! };
      });
      const extra = hasStay() ? stay.stops.map((s, j) => ({ ll: s.ll, name: `${s.ref} ${s.name}`.trim(), desc: `${s.sig} activation, ${s.stayMin} min (at ${destName()}, ${s.day})`, time: stayTimesAt(j).arrive })) : [];
      d.saveFile(`${c.name.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'trip'}.gpx`, tripGpx(c.name, gl, extra), 'application/gpx+xml');
    }
    if (t.closest('#tpOffline') && d.saveOffline) {
      // Only the immediate area around each stop (where you'll operate), not the roads between.
      const places: LatLon[] = [];
      for (const i of active()) legs[i].stops.forEach((s) => places.push(s.ll));
      if (hasStay()) stay.stops.forEach((s) => places.push(s.ll));
      if (!places.length) { d.flash('Add some stops first: the map is saved around each stop', true); return; }
      d.saveOffline($<HTMLInputElement>('tpName').value.trim() || 'Trip', places, departOf(active()[active().length - 1]));
    }
    if (t.closest('#tpSave')) saveTrip();
    if (t.closest('#tpToPlans')) {
      // Active puts the trip's activations in Schedules (and keeps them in step with the trip).
      const box = $<HTMLInputElement>('tpActive');
      if (!box.checked) { box.checked = true; box.dispatchEvent(new Event('change')); } else d.flash('This trip is Active: its activations are in Schedules');
    }
  });
  // Travel days as rows: each leg is From → To rows, one per day; a row's To is a night on the way (legs[i].nights),
  // and the last row ends at the destination (going) or back where you started (coming back).
  let pendingBack = false;
  function syncRows() {
    const nightInfo = (i: number) => {
      const leg = legs[i];
      return leg.route ? stopTimes(leg.route, departOf(i), leg.stops, leg.nights).nightTimes : [];
    };
    const toInput = (i: number, j: number, n: Night) => `<input data-tpnto="${i}:${j}" value="${esc(n.name)}" size="20" aria-label="Where this travel day ends" />`;
    const leaveCells = (i: number, j: number, n: Night, nt: { night: Night; leave: Date }[]) => {
      const tm = nt.find((x) => x.night === n);
      const day = n.day ?? (tm ? isoDay(tm.leave) : '');
      return `<label>Leaving <input type="date" data-tpnday="${i}:${j}" value="${esc(day)}" /></label>
        <label>at <input type="time" data-tpntime="${i}:${j}" value="${esc(n.leave)}" /></label>
        <button type="button" class="mini tprowrm" data-tpnrm="${i}:${j}" aria-label="Remove this stop" title="Remove this stop (the days before and after join up)">✕</button>`;
    };
    const short = (t: string) => esc(t.split(',')[0]);
    // Going.
    const g = legs[0].nights, gnt = nightInfo(0);
    const toBox = $<HTMLInputElement>('tpTo');
    const to0 = $('tpGoTo0');
    const hadFocus = document.activeElement === toBox, caret = toBox.selectionStart;
    if (g.length || !to0.contains(toBox)) $('tpPark').append(toBox); // out of the way while the rows are rebuilt
    if (g.length) to0.innerHTML = toInput(0, 0, g[0]); else if (!to0.contains(toBox)) { to0.innerHTML = ''; to0.append(toBox); }
    $('tpGoExtra').innerHTML = g.map((n, j) => `<div class="plform tprow"><b class="tprowlbl">Day ${j + 2}</b>
      <label>From <span class="tpfromtxt">${short(n.name)}</span></label>
      <label>To <span class="tptoslot" data-tpgoslot="${j}">${j + 1 < g.length ? toInput(0, j + 1, g[j + 1]) : ''}</span></label>
      ${leaveCells(0, j, n, gnt)}</div>`).join('');
    if (g.length) dlg.querySelector<HTMLElement>(`[data-tpgoslot="${g.length - 1}"]`)!.append(toBox);
    if (hadFocus && document.activeElement !== toBox) { toBox.focus(); if (caret != null) toBox.setSelectionRange(caret, caret); }
    // Coming back.
    const b = legs[1].nights, bnt = nightInfo(1);
    const dest = $<HTMLInputElement>('tpTo').value.trim() || legs[0].to?.name || 'your destination';
    const home = legs[0].from?.name || $<HTMLInputElement>('tpFrom').value.trim() || 'Home';
    $('tpBackFrom').textContent = dest.split(',')[0];
    const newInput = '<input data-tpnnew="1" placeholder="Town for the night" size="20" aria-label="Where this travel day ends" />';
    const homeTxt = `<span class="tpfromtxt tpto">${short(home)}</span>`;
    $('tpBackTo0').innerHTML = b.length ? toInput(1, 0, b[0]) : pendingBack ? newInput : homeTxt;
    const rows: string[] = b.map((n, j) => `<div class="plform tprow"><b class="tprowlbl">Day ${j + 2}</b>
      <label>From <span class="tpfromtxt">${short(n.name)}</span></label>
      <label>To <span class="tptoslot">${j + 1 < b.length ? toInput(1, j + 1, b[j + 1]) : pendingBack ? newInput : homeTxt}</span></label>
      ${leaveCells(1, j, n, bnt)}</div>`);
    if (pendingBack) rows.push(`<div class="plform tprow"><b class="tprowlbl">Day ${b.length + 2}</b>
      <label>From <span class="tpfromtxt">the stop above</span></label><label>To ${homeTxt}</label>
      <button type="button" class="mini tprowrm" data-tpnpendrm="1" aria-label="Remove this stop" title="Remove this stop">✕</button></div>`);
    $('tpBackExtra').innerHTML = rows.join('');
  }
  /** Keep a leg's nights in order along the way (as the route goes through them). */
  const sortNights = (i: number) => { const f = legs[i].from?.ll; if (f) legs[i].nights.sort((a, b) => kmBetween(f, a.ll) - kmBetween(f, b.ll)); };
  const nightsChanged = async (i: number) => { sortNights(i); if (legs[i].from && legs[i].to) await routeLeg(i); renderPlan(); draw(); };
  $('tpAddGo').addEventListener('click', async () => {
    const box = $<HTMLInputElement>('tpTo'), text = box.value.trim();
    if (!text) { box.focus(); d.flash('Type where this travel day ends first, then Add stop for the next one', true); return; }
    try {
      const pl = legs[0].to && legs[0].to.name === text ? legs[0].to : await resolve(text, false);
      legs[0].nights.push({ ll: pl.ll, name: pl.name, leave: $<HTMLInputElement>('tpTime').value || '08:00' });
      box.value = '';
      renderPlan(); setStatus('Type where the next day ends (or your destination).');
      box.focus();
    } catch (err) { d.flash((err as Error).message, true); }
  });
  for (const id of ['tpFrom', 'tpTo']) $(id).addEventListener('input', () => { $('tpBackFrom').textContent = ($<HTMLInputElement>('tpTo').value.trim() || 'your destination').split(',')[0]; });
  syncRows();
  $('tpAddBack').addEventListener('click', () => {
    if (!round()) return;
    pendingBack = true; syncRows();
    dlg.querySelector<HTMLInputElement>('[data-tpnnew]')?.focus();
  });
  dlg.addEventListener('change', async (e) => {
    const el = e.target as HTMLInputElement;
    const ij = (v: string) => v.split(':').map(Number) as [number, number];
    try {
      if (el.dataset.tpnto) {
        const [i, j] = ij(el.dataset.tpnto);
        if (!el.value.trim()) { legs[i].nights.splice(j, 1); await nightsChanged(i); return; }
        const pl = await resolve(el.value, false);
        legs[i].nights[j] = { ...legs[i].nights[j], ll: pl.ll, name: pl.name };
        await nightsChanged(i);
      } else if (el.dataset.tpnnew) {
        if (!el.value.trim()) return;
        const pl = await resolve(el.value, false);
        legs[1].nights.push({ ll: pl.ll, name: pl.name, leave: $<HTMLInputElement>('tpRTime').value || '09:00' });
        pendingBack = false;
        await nightsChanged(1);
      } else if (el.dataset.tpnday) {
        const [i, j] = ij(el.dataset.tpnday);
        legs[i].nights[j].day = el.value || undefined;
        renderPlan(); syncLegUi(); setStatus();
      } else if (el.dataset.tpntime) {
        const [i, j] = ij(el.dataset.tpntime);
        legs[i].nights[j].leave = el.value || '08:00';
        renderPlan(); setStatus();
      }
    } catch (err) { d.flash((err as Error).message, true); }
  });
  dlg.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const rm = t.closest<HTMLElement>('[data-tpnrm]');
    if (rm) { const [i, j] = rm.dataset.tpnrm!.split(':').map(Number); legs[i].nights.splice(j, 1); await nightsChanged(i); return; }
    if (t.closest('[data-tpnpendrm]')) { pendingBack = false; syncRows(); }
  });
  // Nights on the way: a travel day ends there and the next starts in the morning (the route goes through it).
  $('tpPlan').addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const add = t.closest<HTMLElement>('[data-tpnightadd]');
    if (add) {
      const i = Number(add.dataset.tpnightadd), box = $('tpPlan').querySelector<HTMLInputElement>(`[data-tpnightplace="${i}"]`);
      const text = box?.value.trim() ?? '';
      if (!text) { box?.focus(); d.flash('Type the town where you\'ll stop for the night', true); return; }
      try {
        const pl = await resolve(text, false);
        legs[i].nights.push({ ll: pl.ll, name: pl.name, leave: i === 0 ? ($<HTMLInputElement>('tpTime').value || '08:00') : ($<HTMLInputElement>('tpRTime').value || '09:00') });
        setStatus(`Routing through ${pl.name}…`);
        await routeLeg(i); renderPlan(); draw();
      } catch (err) { d.flash((err as Error).message, true); }
      return;
    }
    const rm = t.closest<HTMLElement>('[data-tpnightrm]');
    if (rm) { const [i, j] = rm.dataset.tpnightrm!.split(':').map(Number); legs[i].nights.splice(j, 1); await routeLeg(i); renderPlan(); draw(); }
  });
  $('tpPlan').addEventListener('change', (e) => {
    const nt = (e.target as HTMLElement).closest<HTMLInputElement>('[data-tpnighttime]');
    if (nt) { const [i, j] = nt.dataset.tpnighttime!.split(':').map(Number); legs[i].nights[j].leave = nt.value || '08:00'; renderPlan(); return; }
    const s = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-tpstay]');
    if (s) { const [i, js] = idxs(s.dataset.tpstay!); for (const j of js) (i === 2 ? stay.stops : legs[i].stops)[j].stayMin = Number(s.value); renderPlan(); }
    // A site's day and start apply to every reference at it, so they stay together.
    const dy = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-tpday]');
    if (dy) {
      // To another day: at the end of that day's order.
      const js = dy.dataset.tpday!.split(',').map(Number);
      const moving = js.map((j) => stay.stops[j]);
      for (const m of moving) m.day = dy.value;
      stay.stops = [...stay.stops.filter((x) => !moving.includes(x)), ...moving];
      sortStay(); renderPlan();
    }
    const rt = (e.target as HTMLElement).closest<HTMLInputElement>('[data-tproute]');
    if (rt) { dayPlan(rt.dataset.tproute!).routed = rt.checked; sortStay(); renderPlan(); }
    const ds0 = (e.target as HTMLElement).closest<HTMLInputElement>('[data-tpdstart]');
    if (ds0) { dayPlan(ds0.dataset.tpdstart!).start = ds0.value || '08:00'; renderPlan(); }
    const tm = (e.target as HTMLElement).closest<HTMLInputElement>('[data-tptime]');
    if (tm) { for (const j of tm.dataset.tptime!.split(',').map(Number)) stay.stops[j].time = tm.value || '09:00'; sortStay(); renderPlan(); }
  });
  $('tpRefs').addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.tpref');
    if (!row) return;
    const r = (cur === 2 ? stay.refs : legs[cur].refs).find((x) => key(x) === row.dataset.k);
    if (!r) return;
    const onBox = (e.target as HTMLElement).tagName === 'INPUT' || !!(e.target as HTMLElement).closest('label');
    if (onBox) { if (cur === 2) toggleStay(r); else toggle(r); } else map?.panTo(r.ll);
  });
  dlg.querySelectorAll<HTMLElement>('[data-tptab]').forEach((b) => b.addEventListener('click', () => {
    dlg.querySelectorAll('[data-tptab]').forEach((x) => x.classList.toggle('on', x === b));
    $('tpRefs').hidden = b.dataset.tptab !== 'refs';
    $('tpPlan').hidden = b.dataset.tptab !== 'plan';
  }));
  dlg.querySelectorAll<HTMLElement>('[data-tpleg]').forEach((b) => b.addEventListener('click', () => selectLeg(Number(b.dataset.tpleg))));
  $('tpGo').addEventListener('click', () => void find());
  // Enter in From or To finds the route; changing either on a trip that already has one updates it straight away.
  for (const id of ['tpFrom', 'tpTo']) {
    $(id).addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); void find(); } });
    $(id).addEventListener('change', () => { if (legs[0].route && $<HTMLInputElement>('tpTo').value.trim()) void find(); });
  }
  $('tpCorr').addEventListener('change', () => { for (const i of active()) void findRefs(i); });
  // Programs: changes are gathered and searched once, when the list closes (or a moment after the last tick).
  let progTimer = 0;
  const progsChanged = () => {
    $('tpProgLbl').textContent = progLabel(progs());
    clearTimeout(progTimer);
    progTimer = window.setTimeout(() => { progTimer = 0; for (const i of active()) void findRefs(i); void findStay(); }, $<HTMLDetailsElement>('tpProgs').open ? 1500 : 0);
  };
  dlg.querySelectorAll('[data-tpprog]').forEach((c) => c.addEventListener('change', progsChanged));
  const setAll = (on: boolean) => { dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]').forEach((c) => { c.checked = on; }); progsChanged(); };
  $('tpProgAll').addEventListener('click', () => setAll(true));
  $('tpProgNone').addEventListener('click', () => setAll(false));
  $('tpProgs').addEventListener('toggle', () => { if (!$<HTMLDetailsElement>('tpProgs').open && progTimer) { clearTimeout(progTimer); progTimer = 0; for (const i of active()) void findRefs(i); void findStay(); } });
  $('tpRadius').addEventListener('change', () => { stayFit = true; void findStay(); });
  $('tpNewOnly').addEventListener('change', draw);
  $('tpRound').addEventListener('change', () => {
    if (round() && legs[0].route && !legs[1].route) { if (same()) legs[1].vias = legs[0].vias.slice().reverse(); void routeLeg(1); }
    if (round() && legs[0].to && !stay.refs.length) void findStay();
    if (!round()) cur = 0;
    setStatus(); draw(); syncLegUi();
  });
  $('tpSame').addEventListener('change', () => {
    if (same() && round()) { legs[1].vias = legs[0].vias.slice().reverse(); void routeLeg(1); }
  });
  $('tpResetRoute').addEventListener('click', () => { legs[cur].vias = []; void viasChanged(); });
  for (const id of ['tpDate', 'tpTime', 'tpRDate', 'tpRTime']) $(id).addEventListener('change', () => {
    // Stops on days that no longer fall in the stay move to the nearest day that does.
    const ds = days();
    for (const st of stay.stops) if (ds.length && !ds.includes(st.day)) st.day = st.day < ds[0] ? ds[0] : ds[ds.length - 1];
    if (round() && legs[0].to && !stay.refs.length && hasStay()) void findStay();
    renderPlan(); syncLegUi(); setStatus();
  });
  $('tpDate').addEventListener('change', () => { // keep the way back on or after the way there
    if ($<HTMLInputElement>('tpRDate').value < $<HTMLInputElement>('tpDate').value) { $<HTMLInputElement>('tpRDate').value = $<HTMLInputElement>('tpDate').value; renderPlan(); }
  });

  function saveTrip() {
    const c = current();
    if (!c) { d.flash('Find a route first, then save the trip', true); return; }
    tripId = c.id;
    $<HTMLInputElement>('tpName').value = c.name;
    saveTrips([...loadTrips().filter((x) => x.id !== c.id), c]);
    fillSaved();
    d.flash(`Saved "${c.name}"`);
  }
  function newTrip() {
    tripId = ''; legs = [newLeg(), newLeg()]; stay.refs = []; stay.stops = []; dayPlans = {}; cur = 0; fitDone = false; pendingBack = false;
    pendingBack = false;
    $<HTMLInputElement>('tpActive').checked = false;
    for (const id of ['tpName', 'tpFrom', 'tpTo']) $<HTMLInputElement>(id).value = '';
    layer?.clearLayers(); map?.setView([39, -98], 4);
    $('tpStatus').textContent = 'Pick where you\'re going. Routes come from OpenStreetMap (OSRM); references from Spothole.';
    fillSaved(); renderRefs(); renderPlan(); syncLegUi();
  }
  $('tpSaveTop').addEventListener('click', saveTrip);
  $('tpActive').addEventListener('change', () => {
    const on = $<HTMLInputElement>('tpActive').checked;
    if (!current()) { if (on) d.flash('Find a route first; saving the trip then puts its activations in Schedules'); return; }
    saveTrip();
    d.flash(on ? 'Active: its activations are in Schedules now' : 'Not active: its activations are out of Schedules');
  });
  $('tpNew').addEventListener('click', newTrip);
  $('tpDelete').addEventListener('click', () => {
    const t = loadTrips().find((x) => x.id === tripId);
    if (!t) return;
    if (!confirm(`Delete the trip "${t.name}"? This can't be undone. (Schedules you added from it are kept; its activations leave Schedules.)`)) return;
    saveTrips(loadTrips().filter((x) => x.id !== tripId));
    d.flash(`Deleted "${t.name}"`);
    newTrip();
  });

  function fillSaved() {
    const all = loadTrips();
    const sel = $<HTMLSelectElement>('tpSaved');
    sel.innerHTML = `<option value="">Saved trips (${all.length})</option>` + all.slice().sort((a, b) => (tripLegs(b)[0]?.depart ?? '').localeCompare(tripLegs(a)[0]?.depart ?? '')).map((t) => { const l = tripLegs(t); const n = l.reduce((a, x) => a + x.stops.length, 0) + (t.stay?.stops.length ?? 0); return `<option value="${esc(t.id)}">${t.active ? '● ' : ''}${esc(t.name)} · ${esc(l[0] ? new Date(l[0].depart).toLocaleDateString() : '')} (${n} stop${n === 1 ? '' : 's'})</option>`; }).join('');
    sel.value = all.some((t) => t.id === tripId) ? tripId : '';
    sel.hidden = !all.length;
    $('tpDelete').hidden = !all.some((t) => t.id === tripId);
  }
  $<HTMLSelectElement>('tpSaved').addEventListener('change', (e) => {
    const t = loadTrips().find((x) => x.id === (e.target as HTMLSelectElement).value);
    if (!t) return;
    const tl = tripLegs(t);
    if (!tl.length) return;
    tripId = t.id;
    $<HTMLInputElement>('tpName').value = t.name;
    $<HTMLInputElement>('tpActive').checked = !!t.active;
    $('tpDelete').hidden = false;
    legs = [newLeg(), newLeg()];
    tl.forEach((l, i) => { legs[i].from = l.from; legs[i].to = l.to; legs[i].vias = l.vias ?? []; legs[i].stops = l.stops.slice(); legs[i].nights = (l.nights ?? []).slice(); });
    stay.stops = t.stay?.stops.slice() ?? []; stay.refs = []; dayPlans = { ...(t.stay?.days ?? {}) };
    if (t.stay) { const want = d.km() ? t.stay.radiusKm : t.stay.radiusKm / 1.609; const sel = $<HTMLSelectElement>('tpRadius'); sel.value = [...sel.options].map((o) => o.value).reduce((a, b) => (Math.abs(Number(b) - want) < Math.abs(Number(a) - want) ? b : a)); }
    $<HTMLInputElement>('tpRound').checked = tl.length > 1;
    $<HTMLInputElement>('tpSame').checked = t.sameWayBack ?? true;
    $<HTMLInputElement>('tpFrom').value = tl[0].from.name; $<HTMLInputElement>('tpTo').value = tl[0].to.name;
    const d0 = new Date(tl[0].depart);
    $<HTMLInputElement>('tpDate').value = isoDay(d0); $<HTMLInputElement>('tpTime').value = hm(d0);
    if (tl[1]) { const d1 = new Date(tl[1].depart); $<HTMLInputElement>('tpRDate').value = isoDay(d1); $<HTMLInputElement>('tpRTime').value = hm(d1); }
    dlg.querySelectorAll<HTMLInputElement>('[data-tpprog]').forEach((c) => { c.checked = t.programs.includes(c.dataset.tpprog!); });
    $('tpProgLbl').textContent = progLabel(progs());
    ensureMap(); fitDone = false; cur = 0; syncLegUi();
    // Fresh routes and references; the saved shaping and stops are kept.
    void Promise.all(active().map((i) => routeLeg(i))).then(() => findStay());
    dlg.querySelector<HTMLElement>('[data-tptab="plan"]')?.click();
  });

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
    open(id?: string) {
      if (!$<HTMLInputElement>('tpDate').value) {
        const n = new Date(); n.setDate(n.getDate() + 1); $<HTMLInputElement>('tpDate').value = isoDay(n);
        const r = new Date(n); r.setDate(r.getDate() + 2); $<HTMLInputElement>('tpRDate').value = isoDay(r);
      }
      $('tpUnit').textContent = `${d.km() ? 'km' : 'miles'} of the road`;
      fillSaved(); syncLegUi();
      showDlg();
      setTimeout(ensureMap, 50);
      if (id && id !== tripId && loadTrips().some((t) => t.id === id)) setTimeout(() => { const sel = $<HTMLSelectElement>('tpSaved'); sel.value = id; sel.dispatchEvent(new Event('change')); }, 80);
    },
  };
}
