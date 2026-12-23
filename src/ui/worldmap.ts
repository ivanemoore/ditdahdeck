// A small world map drawn on a canvas (for pictures like the activation summary card): land and borders from Natural
// Earth's 1:110m outlines (public domain, via the world-atlas package), zoomed to fit the contacts, with great-circle
// lines from you to each one. The outline data is loaded on first use.
import { greatCircle } from '../geo';

export interface WorldData { land: number[][]; borders: number[][] }
let data: WorldData | null = null;
let loading: Promise<WorldData> | null = null;
/** The outlines (delta-encoded tenths of a degree), loaded once. */
export function loadWorld(): Promise<WorldData> {
  if (data) return Promise.resolve(data);
  loading ??= import('../data/world110.json').then((m) => {
    const dec = (rs: number[][]) => rs.map((r) => { const o = r.slice(); for (let i = 2; i < o.length; i++) o[i] += o[i - 2]; return o; });
    const raw = (m.default ?? m) as WorldData;
    data = { land: dec(raw.land), borders: dec(raw.borders) };
    return data;
  });
  return loading;
}
export const worldLoaded = () => data;
/** Whether these contacts would be shown on the whole world (not zoomed in). */
export function isWorldView(home: [number, number], pts: [number, number][]): boolean {
  const v = fitView(home, pts, 2, 1);
  return v.lon1 - v.lon0 >= 359;
}

export interface MapView { lon0: number; lon1: number; lat0: number; lat1: number; kx: number }
/**
 * The area to show: everything (you and the contacts) with some room around it, at least ~30° wide; the whole world
 * when the contacts are spread around it. Longitudes are measured from yours, so a view can cross the date line.
 */
export function fitView(home: [number, number], pts: [number, number][], w: number, h: number): MapView {
  const unwrap = (lon: number) => home[1] + ((((lon - home[1]) % 360) + 540) % 360) - 180;
  const lats = [home[0], ...pts.map((p) => p[0])], lons = [home[1], ...pts.map((p) => unwrap(p[1]))];
  let lat0 = Math.min(...lats), lat1 = Math.max(...lats), lon0 = Math.min(...lons), lon1 = Math.max(...lons);
  const padLat = Math.max(4, (lat1 - lat0) * 0.15), padLon = Math.max(5, (lon1 - lon0) * 0.12);
  lat0 -= padLat; lat1 += padLat; lon0 -= padLon; lon1 += padLon;
  // At least about the size of a few states.
  const midLat = (lat0 + lat1) / 2;
  if (lon1 - lon0 < 30) { const c = (lon0 + lon1) / 2; lon0 = c - 15; lon1 = c + 15; }
  if (lat1 - lat0 < 18) { const c = midLat; lat0 = c - 9; lat1 = c + 9; }
  if (lon1 - lon0 > 200 || lat1 - lat0 > 110) {
    // Contacts all over: the whole world, centred on you.
    return expand({ lon0: home[1] - 180, lon1: home[1] + 180, lat0: -56, lat1: 76, kx: 1 }, w, h, true);
  }
  lat0 = Math.max(-80, lat0); lat1 = Math.min(85, lat1);
  const kx = Math.max(0.35, Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180));
  return expand({ lon0, lon1, lat0, lat1, kx }, w, h, false);
}
/** Grow the view to the box's shape (so the map fills it), or for the whole world keep it and leave bands. */
function expand(v: MapView, w: number, h: number, world: boolean): MapView {
  if (world) return v;
  const vw = (v.lon1 - v.lon0) * v.kx, vh = v.lat1 - v.lat0;
  if (vw / vh < w / h) { const add = ((vh * w) / h / v.kx - (v.lon1 - v.lon0)) / 2; return { ...v, lon0: v.lon0 - add, lon1: v.lon1 + add }; }
  const add = ((vw * h) / w - vh) / 2;
  return { ...v, lat0: Math.max(-85, v.lat0 - add), lat1: Math.min(88, v.lat1 + add) };
}

export interface MapStyle { sea: string; land: string; coast: string; border: string; grid: string; line: string; dot: string; home: string }
/** Draw the map into (x, y, w, h) of a 2D context. */
export function drawWorld(g: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, home: [number, number],
  pts: { ll: [number, number]; label?: string }[], st: MapStyle, world = data) {
  const v = fitView(home, pts.map((p) => p.ll), box.w, box.h);
  const sc = Math.min(box.w / ((v.lon1 - v.lon0) * v.kx), box.h / (v.lat1 - v.lat0));
  const mw = (v.lon1 - v.lon0) * v.kx * sc, mh = (v.lat1 - v.lat0) * sc;
  const ox = box.x + (box.w - mw) / 2, oy = box.y + (box.h - mh) / 2;
  const X = (lon: number) => ox + (lon - v.lon0) * v.kx * sc, Y = (lat: number) => oy + (v.lat1 - lat) * sc;
  g.save();
  g.beginPath(); g.roundRect(ox, oy, mw, mh, 14); g.clip();
  g.fillStyle = st.sea; g.fillRect(ox, oy, mw, mh);
  // Graticule every 30° (15° when zoomed in).
  const step = v.lon1 - v.lon0 > 120 ? 30 : v.lon1 - v.lon0 > 50 ? 15 : 10;
  g.strokeStyle = st.grid; g.lineWidth = 1;
  for (let lo = Math.ceil(v.lon0 / step) * step; lo <= v.lon1; lo += step) { g.beginPath(); g.moveTo(X(lo), oy); g.lineTo(X(lo), oy + mh); g.stroke(); }
  for (let la = Math.ceil(v.lat0 / step) * step; la <= v.lat1; la += step) { g.beginPath(); g.moveTo(ox, Y(la)); g.lineTo(ox + mw, Y(la)); g.stroke(); }
  if (world) {
    // Each outline is drawn shifted by ±360° too, so a view across the date line still has its land.
    const shifts = [-360, 0, 360].filter((s) => v.lon0 < 180 + s && v.lon1 > -180 + s);
    const path = (r: number[], s: number, close: boolean) => {
      g.moveTo(X(r[0] / 10 + s), Y(r[1] / 10));
      for (let i = 2; i < r.length; i += 2) g.lineTo(X(r[i] / 10 + s), Y(r[i + 1] / 10));
      if (close) g.closePath();
    };
    g.beginPath();
    for (const s of shifts) for (const r of world.land) path(r, s, true);
    g.fillStyle = st.land; g.fill('evenodd');
    g.strokeStyle = st.coast; g.lineWidth = 1; g.stroke();
    g.beginPath();
    for (const s of shifts) for (const r of world.borders) path(r, s, false);
    g.strokeStyle = st.border; g.lineWidth = 0.8; g.stroke();
  }
  // Great-circle lines, then the contacts, then you.
  g.strokeStyle = st.line; g.lineWidth = 1.6;
  for (const p of pts) {
    const arc = greatCircle(home, p.ll, 40);
    g.beginPath();
    arc.forEach(([la, lo], i) => { const x = X(lo), y = Y(la); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
  }
  const unwrap = (lon: number) => home[1] + ((((lon - home[1]) % 360) + 540) % 360) - 180;
  g.fillStyle = st.dot; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5;
  for (const p of pts) { g.beginPath(); g.arc(X(unwrap(p.ll[1])), Y(p.ll[0]), 5.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.font = '600 15px system-ui, -apple-system, "Segoe UI", sans-serif'; g.textBaseline = 'middle';
  for (const p of pts) if (p.label) {
    // To the right of the dot, or to the left where it would run off the map.
    const tw = g.measureText(p.label).width, px = X(unwrap(p.ll[1]));
    const x = px + 9 + tw > ox + mw - 4 ? px - 9 - tw : px + 9, y = Math.min(oy + mh - 10, Math.max(oy + 10, Y(p.ll[0])));
    g.lineWidth = 4; g.strokeStyle = 'rgba(8,12,16,.85)'; g.strokeText(p.label, x, y); g.fillStyle = '#f2f5f8'; g.fillText(p.label, x, y);
  }
  g.fillStyle = st.home; g.strokeStyle = '#0c1217'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(X(home[1]), Y(home[0]), 8, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
  return { x: ox, y: oy, w: mw, h: mh };
}
