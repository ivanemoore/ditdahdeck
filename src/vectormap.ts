// The base map: OpenFreeMap's vector tiles drawn with MapLibre inside Leaflet (loaded only when a map opens).
// Every file goes through the device's map store, so places you've viewed or saved work without signal.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerSrc from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw';
import L from 'leaflet';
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
  const light = kind === 'light';
  if (!light) for (const l of st.layers) {
    if (l.id === 'water' && l.type === 'fill') l.paint = { ...l.paint, 'fill-color': '#132233' };
    if (l.id === 'landuse_park' && l.type === 'fill') l.paint = { ...l.paint, 'fill-color': '#173022' };
  }
  // Under the labels, roads and buildings: before the first of those.
  const at = st.layers.findIndex((l) => l.type === 'symbol' || /^(road|highway|tunnel|bridge|building|transportation)/.test(l.id));
  const parks: maplibregl.LayerSpecification[] = [
    { id: 'ddd_park', type: 'fill', source: src, 'source-layer': 'park', paint: { 'fill-color': light ? '#7cc48f' : '#1f5a35', 'fill-opacity': light ? 0.25 : 0.28 } },
    { id: 'ddd_park_edge', type: 'line', source: src, 'source-layer': 'park', minzoom: 7, paint: { 'line-color': light ? '#2e8a4c' : '#4fae6f', 'line-opacity': 0.7, 'line-width': 1.2, 'line-dasharray': [3, 2] } },
  ];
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
