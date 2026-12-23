// Maidenhead grid locators and great-circle distance.
export function gridToLatLon(grid: string): [number, number] | null {
  const g = grid.trim().toUpperCase();
  if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?/.test(g)) return null;
  let lon = (g.charCodeAt(0) - 65) * 20 - 180 + Number(g[2]) * 2;
  let lat = (g.charCodeAt(1) - 65) * 10 - 90 + Number(g[3]);
  if (g.length >= 6) {
    lon += (g.charCodeAt(4) - 65) * (2 / 24) + 1 / 24;
    lat += (g.charCodeAt(5) - 65) * (1 / 24) + 1 / 48;
  } else { lon += 1; lat += 0.5; }
  return [lat, lon];
}

export function distanceMiles(a: [number, number], b: [number, number]): number {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
  const x = Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** The point a distance (miles) away on a bearing (°) from a. */
export function destination(a: [number, number], brg: number, miles: number): [number, number] {
  const rad = Math.PI / 180, d = miles / 3958.8, t = brg * rad, la = a[0] * rad, lo = a[1] * rad;
  const lat = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(t));
  const lon = lo + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat));
  return [lat / rad, ((lon / rad + 540) % 360) - 180];
}

/** Lat/lon → 6-character Maidenhead locator (e.g. DM43gl). */
export function latLonToGrid(lat: number, lon: number): string {
  let x = lon + 180, y = lat + 90;
  const A = 'ABCDEFGHIJKLMNOPQR', a = 'abcdefghijklmnopqrstuvwx';
  const f1 = A[Math.floor(x / 20)], f2 = A[Math.floor(y / 10)];
  x %= 20; y %= 10;
  const s1 = Math.floor(x / 2), s2 = Math.floor(y);
  x -= s1 * 2; y -= s2;
  return `${f1}${f2}${s1}${s2}${a[Math.min(23, Math.floor(x * 12))]}${a[Math.min(23, Math.floor(y * 24))]}`;
}

/** Same square? Compares as many characters as both locators have (4 or 6), case-insensitive. */
export function sameGrid(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length, 6);
  return n >= 4 && a.slice(0, n).toUpperCase() === b.slice(0, n).toUpperCase();
}

/** Points along the great circle from a to b (longitudes unwrapped so lines don't jump across the map). */
export function greatCircle(a: [number, number], b: [number, number], n = 24): [number, number][] {
  const r = Math.PI / 180;
  const [la1, lo1, la2, lo2] = [a[0] * r, a[1] * r, b[0] * r, b[1] * r];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
  if (d < 1e-6) return [a, b];
  const steps = Math.max(2, Math.min(n, Math.ceil(d / r / 3)));
  const out: [number, number][] = [];
  let prev = a[1];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
    const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
    const z = A * Math.sin(la1) + B * Math.sin(la2);
    let lon = Math.atan2(y, x) / r;
    while (lon - prev > 180) lon -= 360;
    while (lon - prev < -180) lon += 360;
    prev = lon;
    out.push([Math.atan2(z, Math.hypot(x, y)) / r, lon]);
  }
  return out;
}
