// Which base map a Leaflet map gets:
//  - a custom raster tile server, if one is set in Settings (kept as you view it, never downloaded ahead);
//  - otherwise OpenFreeMap vector tiles (viewed places kept; areas can be saved for offline use);
//  - OpenStreetMap's raster tiles only where WebGL is missing (viewed tiles kept, never downloaded ahead).
import type * as L from 'leaflet';
import { Lf } from './leafletlazy';
import { CachedTiles } from './maptiles';
import type { MapStyle } from './offlinemaps';

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const VECTOR_ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

let glOk: boolean | null = null;
export function webglOk(): boolean {
  if (glOk !== null) return glOk;
  try { const c = document.createElement('canvas'); glOk = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { glOk = false; }
  return glOk;
}

export interface Basemap { remove(): void }

let style: MapStyle = 'dark';
const live = new Set<() => void>();
/** Dark or light (Settings → Display → Map): redraws every open map. */
export function setMapStyle(k: MapStyle) {
  if (k === style) return;
  style = k;
  for (const redraw of live) redraw();
}
export const mapStyle = () => style;

/** Add the base map to `map`. `custom` is the Settings tile address ('' for the default). */
export function addBasemap(map: L.Map, custom: string, maxZoom: number): Basemap {
  let layer: L.Layer | null = null;
  let gone = false;
  let gen = 0;
  const clear = () => { if (layer) map.removeLayer(layer); layer = null; map.attributionControl?.removeAttribution(VECTOR_ATTRIBUTION); };
  const raster = (url: string, dark: boolean) => {
    layer = new (CachedTiles())(url, { maxZoom, subdomains: 'abc', className: dark ? 'tiles-dark' : '', attribution: OSM_ATTR }).addTo(map);
  };
  const draw = () => {
    const g = ++gen;
    clear();
    if (custom.trim()) raster(custom.trim(), false);
    else if (!webglOk()) raster(OSM_TILES, style === 'dark');
    else {
      void import('./vectormap').then(async ({ vectorLayer }) => {
        const l = await vectorLayer(style);
        if (gone || g !== gen) return;
        layer = l.addTo(map);
        // "Liberty, dimmed": the colour map darkened to sit with the app's dark screens.
        (l as unknown as { getContainer?: () => HTMLElement }).getContainer?.()?.classList.toggle('ofm-dim', style === 'liberty-dim');
        // The vector layer sets no zoom limit of its own; without one the + button never stops.
        map.setMaxZoom(maxZoom);
        map.attributionControl?.addAttribution(VECTOR_ATTRIBUTION);
      }).catch(() => { if (!gone && g === gen) raster(OSM_TILES, style === 'dark'); });
    }
  };
  draw();
  live.add(draw);
  return {
    remove() { gone = true; live.delete(draw); clear(); },
  };
}
