// Which map tiles cover an area or a route (for saving maps for offline use). No DOM here.
/** Tiles covering an area at the given zooms (x/y ranges), for the count and the download. */
export function tilesFor(b: { n: number; s: number; e: number; w: number }, zMin: number, zMax: number): { z: number; x: number; y: number }[] {
  const out: { z: number; x: number; y: number }[] = [];
  const tx = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const ty = (lat: number, z: number) => { const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
  for (let z = zMin; z <= zMax; z++) {
    const x0 = tx(b.w, z), x1 = tx(b.e, z), y0 = ty(b.n, z), y1 = ty(b.s, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ z, x, y });
  }
  return out;
}
/** Tiles along a route and around stops: each point's tile and its neighbours at every zoom (a corridor, not a big box). */
export function tilesAlong(points: { lat: number; lon: number }[], zMin: number, zMax: number, pad = 1): { z: number; x: number; y: number }[] {
  const seen = new Set<string>();
  const out: { z: number; x: number; y: number }[] = [];
  for (let z = zMin; z <= zMax; z++) {
    const n = 2 ** z;
    for (const p of points) {
      const r = (Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180;
      const cx = Math.floor(((p.lon + 180) / 360) * n), cy = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
      for (let dx = -pad; dx <= pad; dx++) for (let dy = -pad; dy <= pad; dy++) {
        const x = (cx + dx + n) % n, y = cy + dy;
        if (y < 0 || y >= n) continue;
        const k = `${z}/${x}/${y}`;
        if (!seen.has(k)) { seen.add(k); out.push({ z, x, y }); }
      }
    }
  }
  return out;
}
