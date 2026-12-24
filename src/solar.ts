// Sun position, day/night (greyline) and HF band conditions from the solar flux and K-index.
const RAD = Math.PI / 180;

/** The point on Earth with the sun straight overhead. */
export function subsolar(t: Date): { lat: number; lon: number } {
  const d = t.getTime() / 86_400_000 - 10957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24; // hours
  let lon = (ra / RAD - gmst * 15) % 360;
  if (lon < -180) lon += 360; if (lon > 180) lon -= 360;
  return { lat: dec / RAD, lon };
}

/** Sun height above the horizon (degrees) at a place. */
export function sunElevation(lat: number, lon: number, t: Date): number {
  const s = subsolar(t);
  const c = Math.sin(lat * RAD) * Math.sin(s.lat * RAD) + Math.cos(lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((lon - s.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, c))) / RAD;
}

/** The night side as a polygon (lat, lon pairs) for the map: the line where the sun is on the horizon, closed over the dark pole. */
export function nightPolygon(t: Date, sunDeg = 0): [number, number][] {
  const s = subsolar(t);
  const dec = s.lat * RAD;
  const pts: [number, number][] = [];
  const off = sunDeg * RAD; // e.g. -6 for the edge of civil twilight
  for (let lon = -180; lon <= 180; lon += 2) {
    const H = (lon - s.lon) * RAD;
    // solve sin(off) = sin(lat)sin(dec) + cos(lat)cos(dec)cos(H) for lat
    const A = Math.sin(dec), B = Math.cos(dec) * Math.cos(H);
    const R = Math.hypot(A, B), phi = Math.atan2(B, A);
    const v = Math.max(-1, Math.min(1, Math.sin(off) / R));
    let lat = (Math.asin(v) - phi) / RAD;
    // pick the solution between -90 and 90
    if (lat < -90) lat += 180; if (lat > 90) lat -= 180;
    if (Math.abs(dec) < 1e-6 && Math.abs(B) < 1e-9) lat = 0;
    pts.push([lat, lon]);
  }
  const darkPole = s.lat > 0 ? -90 : 90;
  return [[darkPole, -180], ...pts, [darkPole, 180]];
}

export type Cond = 'Good' | 'Fair' | 'Poor';
export interface BandCond { band: string; day: Cond; night: Cond }
export interface Propagation { sfi: number | null; k: number | null; a?: number | null; bands: BandCond[]; source: string; at: number; estimated: boolean; geomag?: string }

export const BAND_GROUPS = ['80m-40m', '30m-20m', '17m-15m', '12m-10m'];
const LEVELS: Cond[] = ['Poor', 'Fair', 'Good'];
/** A rough guess from the solar flux and K-index when HamQSL's figures can't be reached. */
export function estimateBands(sfi: number, k: number): BandCond[] {
  const down = k >= 7 ? 2 : k >= 5 ? 1 : 0;
  const lv = (n: number): Cond => LEVELS[Math.max(0, Math.min(2, n - down))];
  return [
    { band: '80m-40m', day: lv(1), night: lv(2) },
    { band: '30m-20m', day: lv(sfi >= 90 ? 2 : 1), night: lv(sfi >= 120 ? 1 : 0) },
    { band: '17m-15m', day: lv(sfi >= 120 ? 2 : sfi >= 90 ? 1 : 0), night: lv(sfi >= 170 ? 1 : 0) },
    { band: '12m-10m', day: lv(sfi >= 150 ? 2 : sfi >= 110 ? 1 : 0), night: lv(0) },
  ];
}

/** HamQSL's solar XML (needs the desktop or Android app: the site doesn't allow browser requests). */
export function parseHamqsl(xml: string): Propagation | null {
  const num = (tag: string) => { const m = new RegExp(`<${tag}>\\s*([\\d.]+)`).exec(xml); return m ? Number(m[1]) : null; };
  const bands: BandCond[] = [];
  for (const g of BAND_GROUPS) {
    const day = new RegExp(`<band name="${g}" time="day">\\s*(\\w+)`).exec(xml)?.[1] as Cond | undefined;
    const night = new RegExp(`<band name="${g}" time="night">\\s*(\\w+)`).exec(xml)?.[1] as Cond | undefined;
    if (day && night) bands.push({ band: g, day, night });
  }
  const sfi = num('solarflux');
  if (sfi == null || bands.length < 4) return null;
  const geomag = /<geomagfield>\s*([^<]+)/.exec(xml)?.[1]?.trim();
  return { sfi, k: num('kindex'), a: num('aindex'), bands, source: 'HamQSL (N0NBH)', at: Date.now(), estimated: false, geomag };
}

/** Which band group a band (in metres, as the band list names it) falls in. */
export function groupOf(band: string): string | null {
  const m = Number(band);
  if (!m) return null;
  if (m >= 40) return '80m-40m';
  if (m >= 20) return '30m-20m';
  if (m >= 15) return '17m-15m';
  if (m >= 10) return '12m-10m';
  return null;
}
