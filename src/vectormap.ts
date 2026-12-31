// The base map: OpenFreeMap's vector tiles drawn with MapLibre inside Leaflet (loaded only when a map opens).
// Every file goes through the device's map store, so places you've viewed or saved work without signal.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerSrc from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw';
import type * as L from 'leaflet';
import { Lf } from './leafletlazy';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { loadCached } from './mapstore';
import { cacheKey, OFM, styleUrl, type MapStyle } from './offlinemaps';

const SCHEME = 'dddmap';
const toLocal = (s: string) => s.split(OFM).join(`${SCHEME}://${OFM.replace(/^https:\/\//, '')}`);
let ready = false;
function setup() {
  if (ready) return;
  ready = true;
  // The worker comes from a blob, so it loads the same way in the Mac/Windows/Linux app (file://), on Android and on the web.
  maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' })));
  maplibregl.addProtocol(SCHEME, async (params, abort) => {
    const url = params.url.replace(`${SCHEME}://`, 'https://');
    const json = params.type === 'json';
    // Styles and tile lists are checked daily (tile addresses change weekly); tiles, icons and fonts as kept.
    const blob = await loadCached(url, cacheKey(url), json ? 86_400_000 : undefined, abort.signal);
    if (!blob) throw new Error(`Map file not available: ${url}`);
    if (json) return { data: JSON.parse(toLocal(await blob.text())) as object };
    if (params.type === 'string') return { data: await blob.text() };
    return { data: await blob.arrayBuffer() };
  });
}

/**
 * OpenFreeMap's dark style, with its files fetched through the device's map store, and a few changes for
 * activators: water a little blue, and parks and protected areas (national parks and forests, wilderness) green
 * with a dashed edge, so you can see whether you're inside one.
 */
async function style(kind: MapStyle): Promise<maplibregl.StyleSpecification> {
  const url = styleUrl(kind);
  const b = await loadCached(url, url, 86_400_000);
  if (!b) throw new Error('Map style not available');
  return tweak(JSON.parse(toLocal(await b.text())) as maplibregl.StyleSpecification, kind);
}
export function tweak(st: maplibregl.StyleSpecification, kind: MapStyle = 'dark'): maplibregl.StyleSpecification {
  const src = Object.entries(st.sources).find(([, v]) => v.type === 'vector')?.[0];
  if (!src) return st;
  if (kind === 'dark') {
    // OpenFreeMap's Dark is nearly black: blue-grey land, dark blue water, lighter borders, roads and labels.
    for (const l of st.layers) {
      const paint = (l as { paint?: Record<string, unknown> }).paint ?? {};
      if (l.id === 'background') paint['background-color'] = '#26313d';
      else if (l.id === 'water' && l.type === 'fill') paint['fill-color'] = '#122a44';
      else if (l.id === 'landuse_park' && l.type === 'fill') paint['fill-color'] = '#2a4433';
      else if (l.type === 'fill' && /ice|glacier/.test(l.id)) paint['fill-color'] = '#3b4957';
      else if (l.type === 'line' && /boundary/.test(l.id)) paint['line-color'] = '#6b7a8a';
      else if (l.type === 'line' && /^(road|highway|tunnel|bridge)/.test(l.id)) paint['line-color'] = '#4a5763';
      else if (l.type === 'line' && /^waterway/.test(l.id)) paint['line-color'] = '#1d4266';
      else if (l.type === 'symbol') paint['text-color'] = '#c9d3dd';
      (l as { paint?: Record<string, unknown> }).paint = paint;
    }
  }
  // Parks and protected areas (national parks and forests, wilderness) shaded green with a dashed edge, so you can
  // see whether you're inside one. Liberty and Bright draw parks themselves; they get the edge only.
  const own = kind === 'liberty' || kind === 'liberty-dim' || kind === 'bright';
  const lightMap = own || kind === 'light';
  const parks: maplibregl.LayerSpecification[] = [
    ...(own ? [] : [{ id: 'ddd_park', type: 'fill', source: src, 'source-layer': 'park', paint: { 'fill-color': lightMap ? '#7cc48f' : '#2f7a4a', 'fill-opacity': lightMap ? 0.25 : 0.22 } } as maplibregl.LayerSpecification]),
    { id: 'ddd_park_edge', type: 'line', source: src, 'source-layer': 'park', minzoom: 7, paint: { 'line-color': lightMap ? '#2e8a4c' : '#5cc07e', 'line-opacity': 0.7, 'line-width': 1.2, 'line-dasharray': [3, 2] } },
  ];
  // Under the labels, roads and buildings: before the first of those.
  const at = st.layers.findIndex((l) => l.type === 'symbol' || /^(road|highway|tunnel|bridge|building|transportation)/.test(l.id));
  st.layers.splice(at < 0 ? st.layers.length : at, 0, ...parks);
  return st;
}

export async function vectorLayer(kind: MapStyle = 'dark'): Promise<L.Layer> {
  setup();
  return maplibreGL({
    style: await style(kind),
    attributionControl: false,
  }) as unknown as L.Layer;
}
