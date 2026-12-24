// Which base map a Leaflet map gets:
//  - a custom raster tile server, if one is set in Settings (kept as you view it, never downloaded ahead);
//  - otherwise OpenFreeMap vector tiles (viewed places kept; areas can be saved for offline use);
//  - OpenStreetMap's raster tiles only where WebGL is missing (viewed tiles kept, never downloaded ahead).
import L from 'leaflet';
import { CachedTiles } from './maptiles';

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

/** Add the base map to `map`. `custom` is the Settings tile address ('' for the default). */
export function addBasemap(map: L.Map, custom: string, maxZoom: number): Basemap {
  let layer: L.Layer | null = null;
  let gone = false;
  const raster = (url: string, dark: boolean) => {
    layer = new CachedTiles(url, { maxZoom, subdomains: 'abc', className: dark ? 'tiles-dark' : '', attribution: OSM_ATTR }).addTo(map);
  };
  if (custom.trim()) raster(custom.trim(), false);
  else if (!webglOk()) raster(OSM_TILES, true);
  else {
    void import('./vectormap').then(async ({ vectorLayer }) => {
      const l = await vectorLayer();
      if (gone) return;
      layer = l.addTo(map);
      map.attributionControl?.addAttribution(VECTOR_ATTRIBUTION);
    }).catch(() => { if (!gone) raster(OSM_TILES, true); });
  }
  return {
    remove() {
      gone = true;
      if (layer) map.removeLayer(layer);
      map.attributionControl?.removeAttribution(VECTOR_ATTRIBUTION);
    },
  };
}
