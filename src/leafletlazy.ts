// Leaflet, the map library, loads the first time a map is shown (it's a big part of the start-up code otherwise).
// Code that draws on a map calls Lf() for the library; whatever creates a map awaits loadLeaflet() first.
import type * as Leaflet from 'leaflet';

let lib: typeof Leaflet | null = null;
let loading: Promise<typeof Leaflet> | null = null;
/** Load Leaflet and its styles (once). */
export function loadLeaflet(): Promise<typeof Leaflet> {
  return (loading ??= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([m]) => {
    lib = ((m as unknown as { default?: typeof Leaflet }).default ?? m) as typeof Leaflet;
    return lib;
  }));
}
/** The loaded library. Only call it where a map exists (so loadLeaflet() has finished). */
export function Lf(): typeof Leaflet {
  if (!lib) throw new Error('The map library has not loaded yet');
  return lib;
}
export const leafletLoaded = () => lib !== null;
