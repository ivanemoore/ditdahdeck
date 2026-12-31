// US Islands (USI) with their positions, for Nearby: the island map usislands.org publishes for Google Earth (a KMZ of
// every island, qualified or not), downloaded once a month and kept on the device. Spothole has USI's numbers and
// names but no positions, so this is where Nearby finds islands around you.
import { httpGetBytes } from '../platform';
import { canonRef } from '../programs';

export const USI_KMZ_URL = 'https://usislands.org/files/KMZ-files/USI_Combined.kmz';
const KEY = 'ditdahdeck.usiIslands.v1';
const MONTH = 30 * 86_400_000;

/** An island: its number (ME015), name, whether it's qualified (S, L or R: shore, lake, river) and where it is. */
export interface UsiIsland { ref: string; name: string; kind: '' | 'S' | 'L' | 'R'; lat: number; lon: number }

/** The islands in a KML document (one Placemark per island: name "ME015S", description "Butter", a Point). */
export function parseUsiKml(kml: string): UsiIsland[] {
  const out: UsiIsland[] = [];
  const dec = (s: string) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, '').trim();
  for (const m of kml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    const pm = m[1];
    const name = dec(/<name>([\s\S]*?)<\/name>/.exec(pm)?.[1] ?? '');
    const id = /^([A-Z]{2})\s*-?\s*(\d{1,3})([SLR])?$/i.exec(name);
    const c = /<coordinates>\s*([-\d.]+)\s*,\s*([-\d.]+)/.exec(pm);
    if (!id || !c) continue;
    const lon = Number(c[1]), lat = Number(c[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    out.push({ ref: canonRef('USI', name), name: dec(/<description>([\s\S]*?)<\/description>/.exec(pm)?.[1] ?? ''), kind: (id[3]?.toUpperCase() ?? '') as UsiIsland['kind'], lat, lon });
  }
  return out;
}

/** The KML inside a KMZ (a zip with one doc.kml, deflated or stored). */
export async function kmzToKml(zip: Uint8Array): Promise<string> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let p = 0;
  while (p + 30 <= zip.length && dv.getUint32(p, true) === 0x04034b50) {
    const method = dv.getUint16(p + 8, true), flags = dv.getUint16(p + 6, true);
    let size = dv.getUint32(p + 18, true);
    const nameLen = dv.getUint16(p + 26, true), extra = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(zip.subarray(p + 30, p + 30 + nameLen));
    const start = p + 30 + nameLen + extra;
    if (flags & 8 && !size) { // sizes after the data: take the central directory's
      const cd = findCentral(zip, dv, name); if (cd === null) throw new Error('Unreadable KMZ'); size = cd;
    }
    const data = zip.subarray(start, start + size);
    if (/\.kml$/i.test(name)) {
      if (method === 0) return new TextDecoder().decode(data);
      if (method !== 8) throw new Error('Unsupported KMZ compression');
      const ds = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(ds).text();
    }
    p = start + size;
  }
  throw new Error('No KML in the KMZ');
}
function findCentral(zip: Uint8Array, dv: DataView, name: string): number | null {
  for (let i = zip.length - 46; i >= 0; i--) {
    if (dv.getUint32(i, true) !== 0x02014b50) continue;
    const n = dv.getUint16(i + 28, true);
    if (new TextDecoder().decode(zip.subarray(i + 46, i + 46 + n)) === name) return dv.getUint32(i + 20, true);
  }
  return null;
}

let mem: UsiIsland[] | null = null;
let loading: Promise<UsiIsland[]> | null = null;
/** The islands: from the device, downloading (again) when there's none or it's a month old. [] if it can't be had. */
export function usiIslands(now = Date.now()): Promise<UsiIsland[]> {
  if (mem) return Promise.resolve(mem);
  return (loading ??= (async () => {
    let saved: { at: number; list: [string, string, string, number, number][] } | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { saved = null; }
    const fromSaved = () => (saved?.list ?? []).map(([ref, name, kind, lat, lon]) => ({ ref, name, kind: kind as UsiIsland['kind'], lat, lon }));
    if (saved && now - saved.at < MONTH) return (mem = fromSaved());
    try {
      const list = parseUsiKml(await kmzToKml(await httpGetBytes(USI_KMZ_URL)));
      if (list.length > 100) {
        try { localStorage.setItem(KEY, JSON.stringify({ at: now, list: list.map((x) => [x.ref, x.name, x.kind, +x.lat.toFixed(5), +x.lon.toFixed(5)]) })); } catch { /* full: kept for this session */ }
        return (mem = list);
      }
    } catch { /* offline, or a browser that can't read usislands.org: use what's saved */ }
    loading = null;
    return fromSaved();
  })());
}
/** Tests: forget what's loaded. */
export const resetUsi = () => { mem = null; loading = null; };
