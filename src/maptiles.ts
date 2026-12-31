// The Leaflet layer for raster map tiles, kept on the device as you view them (storage: mapstore.ts).
import type * as L from 'leaflet';
import { Lf } from './leafletlazy';
import { loadCached } from './mapstore';
export { tilesAlong, tilesFor } from './tilemath';
export { clearTileCache, isCached, loadCached, setTileKeepDays, tileCacheStats, uncache } from './mapstore';
const loadTile = (url: string) => loadCached(url);

type CachedTilesT = new (url: string, o: L.TileLayerOptions) => L.TileLayer;
let cachedCls: CachedTilesT | null = null;
/** The tile layer class (made once Leaflet has loaded). */
export const CachedTiles = (): CachedTilesT => (cachedCls ??= Lf().TileLayer.extend({
  createTile(this: L.TileLayer, coords: L.Coords, done: L.DoneCallback) {
    const img = document.createElement('img');
    img.alt = '';
    const url = this.getTileUrl(coords);
    const direct = () => { img.onerror = () => done(new Error('tile'), img); img.onload = () => done(undefined, img); img.src = url; };
    void loadTile(url).then((blob) => {
      if (!blob) { direct(); return; }
      const obj = URL.createObjectURL(blob);
      img.onload = () => { URL.revokeObjectURL(obj); done(undefined, img); };
      img.onerror = () => { URL.revokeObjectURL(obj); done(new Error('tile'), img); };
      img.src = obj;
    }).catch(direct);
    return img;
  },
}) as unknown as CachedTilesT);

