// Where you are: GPS (with a retry), else pick it on a map or type coordinates or a grid square. (Moved out of main.ts.)
import type * as L from 'leaflet';
import { Lf, loadLeaflet } from '../leafletlazy';
import { addBasemap } from '../basemap';
import { gridToLatLon, latLonToGrid } from '../geo';

export type Loc = { lat: number; lon: number; accuracy: number; source: 'gps' | 'manual' };
export interface LocationDeps {
  platform: () => string;
  /** Text to start the manual picker from (the grid field). */
  startText: () => string;
  home: () => [number, number] | null;
  /** A custom raster tile address from Settings, or '' for the default map. */
  tileUrl: () => string;
}

export function initLocation(d: LocationDeps): () => Promise<Loc | null> {
  const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  const inp = (sel: string) => document.querySelector<HTMLInputElement>(sel)!;
  const geo = (opts: PositionOptions) => new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, opts));
  async function getLocation(): Promise<Loc | null> {
    let why = '';
    if (!('geolocation' in navigator)) why = 'This device doesn’t offer location.';
    else {
      try {
        // Computers have no GPS: one quick Wi-Fi based fix, then straight to picking it by hand.
        // Phones: a precise GPS fix, then a short coarse try.
        const desktop = d.platform() === 'electron' || (d.platform() === 'web' && !/Android|iPhone|iPad/i.test(navigator.userAgent));
        const p = desktop
          ? await geo({ enableHighAccuracy: false, timeout: 6000, maximumAge: 30 * 60_000 })
          : await geo({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
            .catch((e: GeolocationPositionError) => { if (e.code === e.PERMISSION_DENIED) throw e; return geo({ enableHighAccuracy: false, timeout: 6000, maximumAge: 10 * 60_000 }); });
        return { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, source: 'gps' };
      } catch (e) {
        const err = e as GeolocationPositionError;
        why = err.code === err.PERMISSION_DENIED
          ? 'Location permission is off for this app. On a Mac: System Settings → Privacy & Security → Location Services, and allow it for DitDahDeck (or Chrome/Electron). On Android: allow Location for DitDahDeck.'
          : 'Couldn’t get a location fix. A MacBook has no GPS: macOS finds its location from nearby Wi‑Fi networks, so Wi‑Fi must be on (it doesn’t need to be connected) and Location Services allowed for DitDahDeck. In a remote park with no Wi‑Fi around, use your phone, or set the location here.';
      }
    }
    return manualLocation(why);
  }
  const dlgLoc = $('#dlgLoc') as HTMLDialogElement;
  let locMap: L.Map | null = null;
  let locMarker: L.CircleMarker | null = null;
  function parseLoc(text: string): [number, number] | null {
    const t = text.trim();
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) { const la = Number(m[1]), lo = Number(m[2]); return Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [la, lo] : null; }
    return gridToLatLon(t);
  }
  function manualLocation(why: string): Promise<Loc | null> {
    return new Promise((resolve) => {
      let picked: [number, number] | null = parseLoc(d.startText()) ?? d.home();
      $('#locWhy').textContent = why;
      inp('#locInput').value = '';
      const show = () => {
        $('#locPicked').textContent = picked ? `Selected ${picked[0].toFixed(4)}, ${picked[1].toFixed(4)} → grid ${latLonToGrid(picked[0], picked[1])}` : '';
        if (locMap && picked) { (locMarker ??= Lf().circleMarker(picked, { radius: 7, color: '#fff', weight: 2, fillColor: '#e5484d', fillOpacity: 1 }).addTo(locMap)).setLatLng(picked); }
      };
      let result: Loc | null = null;
      const onUse = () => { if (picked) { result = { lat: picked[0], lon: picked[1], accuracy: 0, source: 'manual' }; dlgLoc.close(); } else inp('#locInput').focus(); };
      const onInput = () => { const p = parseLoc(inp('#locInput').value); if (p) { picked = p; show(); locMap?.setView(p, Math.max(locMap.getZoom(), 9)); } };
      const onRetry = async () => { dlgLoc.close(); result = await getLocation(); resolve(result); done = true; };
      let done = false;
      $('#btnLocUse').onclick = onUse;
      $('#btnLocRetry').onclick = onRetry;
      inp('#locInput').oninput = onInput;
      dlgLoc.addEventListener('close', () => { if (!done) { done = true; resolve(result); } }, { once: true });
      dlgLoc.showModal();
      setTimeout(async () => {
        await loadLeaflet();
        if (!locMap) {
          locMap = Lf().map('locMap', { zoomControl: true }).setView(picked ?? [39, -98], picked ? 9 : 3);
          addBasemap(locMap, d.tileUrl(), 15);
          locMap.on('click', (ev: L.LeafletMouseEvent) => { picked = [ev.latlng.lat, ev.latlng.lng]; show(); });
        } else { locMap.invalidateSize(); if (picked) locMap.setView(picked, 9); }
        show();
      }, 50);
    });
  }
  return getLocation;
}
