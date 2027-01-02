import { cachedCallInfo } from '../lookup/callbook';
import { callbookPlace, stateSuffixLatLon } from '../calllocation';
import { viewGet, viewSet } from '../viewstate';
import type * as L from 'leaflet';
import { Lf, leafletLoaded, loadLeaflet } from '../leafletlazy';
import { addBasemap, setMapStyle, type Basemap } from '../basemap';
import { save, activationLabel, QSO_COLORS, type Settings } from '../settings';
import { areaBounds, savedAreas, type MapStyle } from '../offlinemaps';
import { modeClass, modeKey, type Spot } from '../spots/spots';
import { BANDS, bandOf, FT4_FREQS, FT8_FREQS } from '../bands';
import { greatCircle, gridToLatLon, latLonToGrid } from '../geo';
import { qsoLatLon } from '../log/logview';
import { nightPolygon } from '../solar';
import { gridBounds } from '../awards';
import { unitMetres } from '../units';
import { type Pane } from './markup';
import { renderBandMap } from '../bandmap';
import { type Qso } from '../log/qso';
import { type initFt8 } from '../ft8/panel';
import { type Radio, type RadioState } from '../radio/types';
import { type initSpotsTable } from './spotstable';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string | undefined | null) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const inp = (sel: string) => $(sel) as HTMLInputElement;

/** What this part of the app uses from the rest of main.ts (read when used, so start-up order doesn't matter). */
export interface MapPaneDeps {
  /** Your privileges on a band for the mode you're in (band map shading). */
  readonly privFor?: (band: string) => { ok: [number, number][]; edges: [number, number] | null; label: string };
  readonly SIG_COLORS: Record<string, string>;
  readonly allQsos: () => Qso[];
  readonly filteredLog: () => Qso[];
  readonly ft8: ReturnType<typeof initFt8>;
  readonly goodColor: () => string;
  gridLayer: L.LayerGroup | null;
  readonly log: (dir: string, text: string) => void;
  readonly logSel: Set<string>;
  readonly logShown: () => boolean;
  readonly myLatLon: () => [number, number] | null;
  readonly pane: () => Pane;
  readonly placePane: () => void;
  readonly qsos: Qso[];
  readonly radio: (Radio & { stopCw?: () => void }) | null;
  readonly radioBandList: (...a: Parameters<ReturnType<typeof initSpotsTable>['radioBandList']>) => ReturnType<ReturnType<typeof initSpotsTable>['radioBandList']>;
  readonly renderLog: () => void;
  readonly renderSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['renderSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['renderSpots']>;
  readonly selectLog: (id: string, how: 'only' | 'toggle' | 'range') => void;
  readonly selectedSpot: Spot | null;
  readonly settings: Settings;
  readonly showMap: () => boolean;
  readonly spotOf: (call: string) => Spot | undefined;
  readonly spotTags: (sp: Spot) => string;
  readonly contestSpotClass?: (call: string, freqHz: number, mode: string) => string;
  readonly st: RadioState;
  readonly tuneToSpot: (...a: Parameters<ReturnType<typeof initSpotsTable>['tuneToSpot']>) => ReturnType<ReturnType<typeof initSpotsTable>['tuneToSpot']>;
  readonly visibleSpots: (...a: Parameters<ReturnType<typeof initSpotsTable>['visibleSpots']>) => ReturnType<ReturnType<typeof initSpotsTable>['visibleSpots']>;
}

export interface HeardOnMap { call: string; grid: string; snr: number; toMe?: boolean }
export function initMapPane(D: MapPaneDeps) {


// ======================================================================
// Map + band activity
// ======================================================================
let map: L.Map | null = null;
let markers: L.LayerGroup | null = null;
let homeMarker: L.CircleMarker | null = null;
let basemap: Basemap | null = null;
setMapStyle((D.settings as Settings & { mapStyle?: MapStyle }).mapStyle ?? 'dark');
/** A custom raster tile address from Settings, or '' for the default map (OpenFreeMap). */
const customTiles = () => ((D.settings as Settings & { tileUrl?: string }).tileUrl ?? '').trim();
let lastList: Spot[] | null = null;
/** The map, once it's there: loads the map library the first time. */
async function mapReady(): Promise<L.Map | null> {
  await loadLeaflet();
  ensureMap();
  return map;
}
function ensureMap() {
  if (map || !D.showMap()) return;
  if (!leafletLoaded()) {
    // First time a map is shown: load the library, then make the map and draw what's waiting.
    void loadLeaflet().then(() => { ensureMap(); if (map) renderMap(lastList ?? []); window.dispatchEvent(new Event('ddd-map-ready')); });
    return;
  }
  // Where the map was last time (viewstate.ts), else the whole world.
  const was = viewGet<{ lat?: number; lon?: number; z?: number }>('map', {});
  const ok = typeof was.lat === 'number' && typeof was.lon === 'number' && typeof was.z === 'number' && Math.abs(was.lat) <= 85 && was.z >= 1 && was.z <= 18;
  map = Lf().map('map', { worldCopyJump: true, zoomControl: true, attributionControl: true }).setView(ok ? [was.lat!, was.lon!] : [30, -40], ok ? was.z! : 2);
  map.on('moveend', () => { if (!map) return; const c = map.getCenter().wrap(); viewSet('map', { lat: +c.lat.toFixed(4), lon: +c.lng.toFixed(4), z: map.getZoom() }); });
  // A marker's tooltip is drawn inside the map's panes, under the buttons over the map (Heard me, zoom). While one is
  // open, any of those buttons it overlaps steps back under it.
  const overMap = () => [...document.querySelectorAll<HTMLElement>('.view-map .heardbox, #map .leaflet-top')];
  map.on('tooltipopen', (e) => {
    const t = (e as L.TooltipEvent).tooltip.getElement()?.getBoundingClientRect();
    if (!t) return;
    for (const el of overMap()) {
      const r = el.getBoundingClientRect();
      el.classList.toggle('undertip', !(r.right < t.left || r.left > t.right || r.bottom < t.top || r.top > t.bottom));
    }
  });
  map.on('tooltipclose', () => { for (const el of overMap()) el.classList.remove('undertip'); });
  basemap = addBasemap(map, customTiles(), 16);
  drawSavedAreas();
  markers = Lf().layerGroup().addTo(map);
  map.on('moveend', () => renderUnworked());
}
/** Maps saved for offline, outlined (dashed) on the main map so you can see what's covered. */
let savedAreaLayer: L.LayerGroup | null = null;
function drawSavedAreas() {
  if (!map) return;
  savedAreaLayer ??= Lf().layerGroup().addTo(map);
  savedAreaLayer.clearLayers();
  for (const a of savedAreas()) for (const b of areaBounds(a)) {
    Lf().rectangle(b, { color: '#f5a524', weight: 1.5, dashArray: '6 4', fill: false, interactive: true })
      .bindTooltip(`${esc(a.name)}${a.parts ? ` (part ${a.part} of ${a.parts})` : ''}: saved for offline`, { sticky: true }).addTo(savedAreaLayer);
  }
}
/** On the Digital screen a map click doesn't retune (that would break FT8): it offers to work the station next. */
async function spotOnMapClicked(sp: Spot) {
  if (!D.settings.ft8Mode || D.settings.ft8.other) { void D.tuneToSpot(sp); return; }
  if (!confirm(`Hunt ${sp.call} on ${D.settings.ft8.mode}? DitDahDeck will call ${sp.call} as soon as it's heard calling CQ.`)) return;
  const band = bandOf(sp.freqHz)?.name;
  const dials = D.settings.ft8.mode === 'FT4' ? FT4_FREQS : FT8_FREQS;
  if (band && band !== bandOf(D.st.freqHz)?.name && dials[band] && D.radio && D.st.connected) {
    if (!confirm(`${sp.call} is on ${band} m. Move to the ${band} m ${D.settings.ft8.mode} frequency?`)) return;
    await D.radio.setFrequency(dials[band]).catch((e) => D.log('err', (e as Error).message));
  }
  await D.ft8.huntCall(sp.call);
}
/** The Digital screen's mode: FT8, FT4, or a keyboard/beacon mode (PSK31, RTTY, OLIVIA, HELL, WSPR…). */
const digiMode = () => D.settings.ft8.other || D.settings.ft8.mode;
/** PSK speeds count as one for spots (a PSK31 spot is useful when on PSK63). */
const digiModeKey = (m: string) => (m.startsWith('PSK') ? 'PSK' : m);
/** Which spots the map shows: map options, and in Digital mode only that digital mode. */
function mapSpots(list: Spot[]): Spot[] {
  const mo = D.settings.mapOpts;
  if (!mo.spots) return [];
  if (D.settings.ft8Mode) return list.filter((sp) => digiModeKey(modeKey(sp.mode)) === digiModeKey(digiMode()));
  const cls = (sp: Spot) => modeClass(sp.mode);
  switch (mo.spotModes) {
    case 'cw': return list.filter((sp) => cls(sp) === 'CW');
    case 'ssb': return list.filter((sp) => cls(sp) === 'SSB');
    case 'data': return list.filter((sp) => cls(sp) === 'DATA');
    case 'cw+ssb': return list.filter((sp) => cls(sp) !== 'DATA');
    default: return list;
  }
}
let mapLayersDirty = true;
let extraLayer: L.LayerGroup | null = null;
/** Stations heard on a keyboard mode (JS8) with a grid: dots on the map, click to pick one. */
let heardLayer: L.LayerGroup | null = null;
function showHeard(list: HeardOnMap[] | null, onClick?: (call: string) => void) {
  heardLayer?.remove();
  heardLayer = null;
  if (!map || !list?.length) return;
  heardLayer = Lf().layerGroup();
  for (const h of list) {
    const pt = gridToLatLon(h.grid);
    if (!pt) continue;
    Lf().circleMarker(pt, { radius: 5, weight: 1, color: '#0f1419', fillColor: h.toMe ? '#ff7a59' : '#4cc9f0', fillOpacity: 0.95 })
      .bindTooltip(`<b>${esc(h.call)}</b> ${esc(h.grid)} ${h.snr > 0 ? '+' : ''}${h.snr} dB`)
      .on('click', () => onClick?.(h.call))
      .addTo(heardLayer);
  }
  heardLayer.addTo(map);
}
let unworkedLayer: L.LayerGroup | null = null;
function workedGridSet(): Set<string> {
  const g = new Set<string>();
  for (const q of D.allQsos()) if (q.grid && /^[A-R]{2}\d{2}/i.test(q.grid)) g.add(q.grid.slice(0, 4).toUpperCase());
  return g;
}
/** Grid overlays, my QSOs and range rings. Rebuilt when options or the log change. */
// ---- The station the Digital QSO is with, on the map ----
let qsoTarget: { call: string; grid?: string; stage: string } | null = null;
let targetLayer: L.LayerGroup | null = null;
function drawQsoTarget() {
  targetLayer?.remove(); targetLayer = null;
  if (!map || !qsoTarget) return;
  const sp = D.spotOf(qsoTarget.call);
  // No grid in their messages (a portable or special-event call can't send one): the spot, then the callbook (for a plain
  // call), then a US state named in the suffix (W1AW/4FL).
  const info = callbookPlace(qsoTarget.call) ? cachedCallInfo(qsoTarget.call) : null;
  const ll: [number, number] | null = qsoTarget.grid ? gridToLatLon(qsoTarget.grid)
    : sp?.lat !== undefined && sp?.lon !== undefined ? [sp.lat, sp.lon]
    : info?.grid ? gridToLatLon(info.grid) : info?.lat !== undefined && info?.lon !== undefined ? [info.lat, info.lon]
    : stateSuffixLatLon(qsoTarget.call);
  if (!ll) return;
  targetLayer = Lf().layerGroup();
  const home = D.myLatLon();
  // The short way round (great circle), across the Pacific when that's shorter; the station's marker at the
  // line's end, on whichever copy of the world that is.
  const path = home ? greatCircle(home, ll, 48) : null;
  if (path) Lf().polyline(path, { color: '#f5a524', weight: 2, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(targetLayer);
  const at = path ? path.at(-1)! : ll;
  const stage: Record<string, string> = { call: 'calling', report: 'sending report', rreport: 'sending R-report', rr73: 'sending RR73', '73': 'sending 73' };
  Lf().marker(at, {
    icon: Lf().divIcon({ className: 'qsotarget', html: `<i></i><b>${esc(qsoTarget.call)}</b>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
    zIndexOffset: 2000, interactive: true,
  }).bindTooltip(`QSO with ${esc(qsoTarget.call)}${qsoTarget.grid ? ` · ${esc(qsoTarget.grid)}` : ''} · ${stage[qsoTarget.stage] ?? qsoTarget.stage}`).addTo(targetLayer);
  targetLayer.addTo(map);
}
// ---- Logbook on the map: a line from where I was to each QSO shown in the logbook ----
let logMapLayer: L.LayerGroup | null = null;
const logMapItems = new Map<string, { line: L.Polyline; dot: L.CircleMarker }>();
const qsoCol = () => D.settings.mapOpts.qsoColor || QSO_COLORS.qso;
const selCol = () => D.settings.mapOpts.qsoSelColor || QSO_COLORS.sel;
const logLine = () => ({ color: qsoCol(), weight: 1.2, opacity: 0.45 });
const logSel = () => ({ color: selCol(), weight: 3, opacity: 1 });
function drawLogOnMap() {
  logMapLayer?.remove(); logMapLayer = null; logMapItems.clear();
  if (!map || D.pane() !== 'map' || !D.logShown()) return;
  logMapLayer = Lf().layerGroup();
  const list = D.filteredLog().sort((a, b) => b.timeOn.localeCompare(a.timeOn)).slice(0, 1500);
  for (const q of list) {
    const to = qsoLatLon(q), from = gridToLatLon(q.myGrid || D.settings.myGrid);
    if (!to || !from) continue;
    const pts = greatCircle(from, to);
    const line = Lf().polyline(pts, { ...logLine(), interactive: false });
    const dot = Lf().circleMarker(pts.at(-1)!, { radius: 4, weight: 1, color: '#0f1419', fillColor: qsoCol(), fillOpacity: 0.95 })
      .bindTooltip(`<b>${esc(q.call)}</b> ${q.timeOn.slice(0, 16).replace('T', ' ')}z · ${esc(q.mode)} · ${(q.freqHz / 1000).toFixed(1)} kHz${q.theirRef ? ` · ${esc(q.theirSig ?? '')} ${esc(q.theirRef)}` : ''}`)
      .on('click', () => { D.selectLog(q.id, 'only'); document.querySelector(`#logList tr[data-id="${q.id}"]`)?.scrollIntoView({ block: 'nearest' }); });
    line.addTo(logMapLayer); dot.addTo(logMapLayer);
    logMapItems.set(q.id, { line, dot });
  }
  logMapLayer.addTo(map);
  styleLogMap();
}
function styleLogMap() {
  for (const [id, it] of logMapItems) {
    const on = D.logSel.has(id);
    it.line.setStyle(on ? logSel() : logLine());
    it.dot.setStyle(on ? { fillColor: selCol(), radius: 7 } : { fillColor: qsoCol(), radius: 4 });
    if (on) { it.line.bringToFront(); it.dot.bringToFront(); }
  }
}
function focusQsoOnMap(id: string) {
  const it = logMapItems.get(id);
  if (!map || !it) return;
  const b = it.line.getBounds();
  if (!map.getBounds().contains(b)) map.fitBounds(b.pad(0.3), { maxZoom: 6, animate: true });
}
function renderMapExtras() {
  if (!map) return;
  if (D.logShown() && !logMapLayer) drawLogOnMap();
  if (qsoTarget && !targetLayer) drawQsoTarget();
  const mo = D.settings.mapOpts;
  const key = `${JSON.stringify(mo)}|${D.qsos.length}|${D.settings.myGrid}|${activationLabel(D.settings)}|${mo.greyline ? Math.floor(Date.now() / 300_000) : ''}`;
  if (!mapLayersDirty && extraLayer && (extraLayer as L.LayerGroup & { key?: string }).key === key) return;
  mapLayersDirty = false;
  extraLayer?.remove();
  extraLayer = Lf().layerGroup();
  (extraLayer as L.LayerGroup & { key?: string }).key = key;
  if (mo.greyline) {
    // night side, with a lighter band for twilight (the greyline itself)
    const t = new Date();
    for (const w of [[0, 0.2], [-6, 0.14], [-12, 0.12]] as const) {
      const ring = nightPolygon(t, w[0]);
      for (const shift of [-360, 0, 360]) Lf().polygon(ring.map(([la, lo]) => [la, lo + shift] as [number, number]), { stroke: false, fillColor: '#000814', fillOpacity: w[1], interactive: false }).addTo(extraLayer);
    }
  }
  const worked = workedGridSet();
  if (mo.grids === 'worked' || mo.grids === 'both') {
    for (const g of worked) Lf().rectangle(gridBounds(g), { color: D.goodColor(), weight: 0.6, fillOpacity: 0.22, interactive: false }).addTo(extraLayer);
  }
  if (mo.qsos !== 'off') {
    const today = new Date().toISOString().slice(0, 10);
    const label = activationLabel(D.settings);
    for (const q of D.qsos) {
      if (mo.qsos === 'today' && q.timeOn.slice(0, 10) !== today) continue;
      if (mo.qsos === 'activation' && (q.timeOn.slice(0, 10) !== today || (label && q.myRef !== label))) continue;
      const pt = q.grid ? gridToLatLon(q.grid) : null;
      if (!pt) continue;
      Lf().circleMarker(pt, { radius: 4, weight: 1, color: '#0f1419', fillColor: qsoCol(), fillOpacity: 0.9 })
        .bindTooltip(`<b>${esc(q.call)}</b> ${q.timeOn.slice(0, 16).replace('T', ' ')}z ${esc(q.mode)}`).addTo(extraLayer);
    }
  }
  const home = D.myLatLon();
  if (home && mo.range > 0) for (let r = mo.range; r <= mo.range * 3; r += mo.range) {
    Lf().circle(home, { radius: unitMetres(r, D.settings.units), color: '#8b9bab', weight: 1, fill: false, dashArray: '4 6', interactive: false }).bindTooltip(`${r} ${D.settings.units}`).addTo(extraLayer);
  }
  extraLayer.addTo(map);
  renderUnworked();
}
/** Not-worked grids: only for what's on screen (there are 32,400 grid squares). */
function renderUnworked() {
  unworkedLayer?.remove(); unworkedLayer = null;
  const mo = D.settings.mapOpts;
  if (!map || (mo.grids !== 'unworked' && mo.grids !== 'both')) { ($('#gridQ') as HTMLElement).hidden = true; return; }
  const b = map.getBounds();
  const s0 = Math.max(-90, Math.floor(b.getSouth())), n0 = Math.min(90, Math.ceil(b.getNorth()));
  const w0 = Math.floor(b.getWest() / 2) * 2, e0 = Math.ceil(b.getEast() / 2) * 2;
  const cells = ((n0 - s0) * (e0 - w0)) / 2;
  // Too many to draw: a small ? by Heard me says why (hover or tap it), not a note across the map.
  ($('#gridQ') as HTMLElement).hidden = cells <= 2500;
  if (cells > 2500) return;
  const worked = workedGridSet();
  unworkedLayer = Lf().layerGroup();
  for (let lat = s0; lat < n0; lat++) for (let lon = w0; lon < e0; lon += 2) {
    const g = latLonToGrid(lat + 0.5, ((lon + 1 + 540) % 360) - 180).slice(0, 4);
    if (worked.has(g)) continue;
    Lf().rectangle([[lat, lon], [lat + 1, lon + 2]], { color: '#ff8fab', weight: 0.5, fillOpacity: 0.06, dashArray: '2 3', interactive: false }).addTo(unworkedLayer);
  }
  unworkedLayer.addTo(map);
}
function renderMap(list: Spot[]) {
  if (!D.showMap()) return;
  lastList = list;
  ensureMap();
  if (!map || !markers) return;
  markers.clearLayers();
  for (const sp of mapSpots(list)) {
    if (sp.lat === undefined || sp.lon === undefined) continue;
    const sel = D.selectedSpot?.id === sp.id;
    const m = Lf().circleMarker([sp.lat, sp.lon], {
      radius: sel ? 9 : 6, weight: sel ? 3 : 1, color: sel ? '#fff' : '#0f1419',
      fillColor: D.SIG_COLORS[sp.sig] ?? D.SIG_COLORS.DX, fillOpacity: 0.9,
    });
    m.bindTooltip(`<b>${esc(sp.call)}</b> ${(sp.freqHz / 1000).toFixed(1)} ${esc(sp.mode)}<br>${esc(sp.sig)} ${esc(sp.refs.map((r) => r.id).join(', '))}<br>${esc(sp.refs[0]?.name ?? '')}`,
      D.settings.mapOpts.labels ? { permanent: true, direction: 'right', className: 'maplabel', offset: [6, 0] } : undefined);
    m.on('click', () => void spotOnMapClicked(sp));
    m.addTo(markers);
  }
  const home = D.myLatLon();
  if (home) {
    if (!homeMarker) homeMarker = Lf().circleMarker(home, { radius: 6, color: '#fff', weight: 2, fillColor: '#e5484d', fillOpacity: 1 }).bindTooltip('You');
    homeMarker.setLatLng(home).addTo(map);
  }
  renderMapExtras();
}
function renderActivity(list: Spot[]) {
  if (D.settings.mapOpts.activity === false) return;
  if (!D.showMap()) return;
  const conts = ['NA', 'SA', 'EU', 'AF', 'AS', 'OC'];
  // The radio's bands (HF for the HF radios; 2 m / 70 cm for a handheld).
  const okB = D.radioBandList();
  const bands = BANDS.map((b) => b.name).filter((b) => !okB || okB.includes(b));
  const counts: Record<string, Record<string, number>> = {};
  for (const sp of list) {
    const b = bandOf(sp.freqHz)?.name;
    if (!b || !sp.continent) continue;
    (counts[sp.continent] ??= {})[b] = ((counts[sp.continent] ??= {})[b] ?? 0) + 1;
  }
  const max = Math.max(1, ...Object.values(counts).flatMap((r) => Object.values(r)));
  const rig = bandOf(D.st.freqHz)?.name;
  $('#activity').innerHTML = `<tr><th></th>${bands.map((b) => `<th class="${b === rig ? 'rig' : ''}" data-actband="${b}">${b === '70c' ? '70cm' : b}</th>`).join('')}</tr>` +
    conts.map((c) => `<tr><th>${c}</th>${bands.map((b) => {
      const n = counts[c]?.[b] ?? 0;
      return `<td style="--a:${n ? 0.15 + 0.85 * (n / max) : 0}" data-actband="${b}">${n || ''}</td>`;
    }).join('')}</tr>`).join('');
  document.querySelectorAll<HTMLElement>('[data-actband]').forEach((el) => el.addEventListener('click', () => {
    (inp('#fBand') as unknown as HTMLSelectElement).value = el.dataset.actband!;
    D.renderSpots();
  }));
}
function setPane(p: Pane) {
  const cur = D.pane(), lv = D.settings.logView;
  let next: Pane = cur === p ? 'none' : p;
  if (lv.together) {
    // Map and Logbook can share the side pane: each button shows or hides its own half.
    // Adding the other half keeps the pane the width you set (it used to widen to 55% and save that over yours).
    if (p === 'log' && cur === 'map') { lv.dualLog = !lv.dualLog; next = 'map'; }
    else if (p === 'map' && cur === 'map' && lv.dualLog) { lv.dualLog = false; next = 'log'; }
    else if (p === 'map' && cur === 'log') { lv.dualLog = true; next = 'map'; }
    else if (p === 'log') lv.dualLog = false;
  }
  (D.settings as Settings & { pane?: Pane }).pane = next;
  save(D.settings);
  applyPane();
}
// Map and Logbook side by side need 160 + 220 px: in a narrower pane (a phone on its side, a small window) the
// logbook column ran past the edge (Jan 2027), so there the map gives up room (styles.css, .narrowdual).
{
  const mp = document.querySelector<HTMLElement>('.map-pane');
  if (mp && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => mp.classList.toggle('narrowdual', mp.clientWidth > 0 && mp.clientWidth < 400)).observe(mp);
}
function applyPane() {
  const next = D.pane();
  const shell = $('#shell');
  shell.classList.toggle('nomap', next === 'none');
  shell.classList.remove('pane-map', 'pane-log', 'pane-band', 'pane-none');
  shell.classList.add(`pane-${next}`);
  const dual = next === 'map' && D.logShown();
  document.querySelector('.map-pane')!.classList.toggle('dual', dual);
  document.querySelector('.map-pane')!.classList.toggle('stack', D.settings.logView.place === 'below');
  ($('#btnLogPlace') as HTMLElement).hidden = !dual;
  ($('#mapView') as HTMLElement).hidden = next !== 'map';
  ($('#logView') as HTMLElement).hidden = !D.logShown();
  ($('#bandView') as HTMLElement).hidden = next !== 'band';
  $('#btnBandMap').classList.toggle('on', next === 'band');
  D.placePane();
  if (next === 'band') renderBand();
  $('#btnMap').classList.toggle('on', next === 'map');
  $('#btnLogbook').classList.toggle('on', D.logShown());
  if (D.logShown()) D.renderLog(); else drawLogOnMap();
  if (next === 'map') { D.renderSpots(); setTimeout(() => map?.invalidateSize(), 50); } else { D.gridLayer?.remove(); D.gridLayer = null; }
}
$('#btnMap').addEventListener('click', () => setPane('map'));
$('#btnBandMap').addEventListener('click', () => setPane('band'));

// ---- Band map ----
function bandForMap() {
  const sel = ($('#bmBand') as HTMLSelectElement).value;
  return (sel ? BANDS.find((b) => b.name === sel) : null) ?? (D.st.connected ? bandOf(D.st.freqHz) : null) ?? BANDS.find((b) => b.name === '20')!;
}
function renderBand() {
  if (D.pane() !== 'band' || D.settings.ft8Mode) return;
  const band = bandForMap();
  const today = new Date().toISOString().slice(0, 10);
  const workedToday = new Set(D.qsos.filter((q) => q.timeOn.slice(0, 10) === today && bandOf(q.freqHz)?.name === band.name).map((q) => q.call));
  const list = D.visibleSpots().filter((sp) => sp.freqHz >= band.lo && sp.freqHz <= band.hi);
  $('#bmInfo').textContent = `${band.name}m · ${list.length} spot${list.length === 1 ? '' : 's'}`;
  renderBandMap($('#bandMap'), {
    band, vfoHz: D.st.connected ? D.st.freqHz : null, spots: list, pxPerKhz: D.settings.bandMapZoom, colors: D.SIG_COLORS,
    tags: D.spotTags, worked: (sp) => workedToday.has(sp.call), cls: (sp) => D.contestSpotClass?.(sp.call, sp.freqHz, sp.mode || 'CW') ?? '',
    onTune: (hz) => { if (D.radio && D.st.connected) void D.radio.setFrequency(hz).catch((e) => D.log('err', e.message)); },
    onSpot: (sp) => void D.tuneToSpot(sp),
    priv: D.privFor?.(band.name),
  });
}
($('#bmBand') as HTMLSelectElement).addEventListener('change', () => renderBand());
$('#bmIn').addEventListener('click', () => { D.settings.bandMapZoom = Math.min(40, D.settings.bandMapZoom * 1.5); save(D.settings); renderBand(); });
$('#bmOut').addEventListener('click', () => { D.settings.bandMapZoom = Math.max(0.5, D.settings.bandMapZoom / 1.5); save(D.settings); renderBand(); });
let lastBandVfo = 0;
setInterval(() => { if (D.pane() === 'band' && Math.abs(D.st.freqHz - lastBandVfo) > 50) { lastBandVfo = D.st.freqHz; renderBand(); } }, 500);

  return {
    applyPane,
    get basemap() { return basemap; }, set basemap(v: typeof basemap) { basemap = v; },
    get customTiles() { return customTiles; },
    get digiMode() { return digiMode; },
    get digiModeKey() { return digiModeKey; },
    drawLogOnMap,
    drawQsoTarget,
    drawSavedAreas,
    ensureMap,
    mapReady,
    focusQsoOnMap,
    get map() { return map; },
    get mapLayersDirty() { return mapLayersDirty; }, set mapLayersDirty(v: typeof mapLayersDirty) { mapLayersDirty = v; },
    get qsoTarget() { return qsoTarget; }, set qsoTarget(v: typeof qsoTarget) { qsoTarget = v; },
    renderActivity,
    renderBand,
    renderMap,
    renderMapExtras,
    setPane,
    showHeard,
    styleLogMap,
  };
}
