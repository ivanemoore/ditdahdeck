// Trip planner logic: references along a driving route, when you'd reach each one, and exports (Google Maps
// directions links, GPX). Pure functions; the window is in ui/tripplanner.ts.
import { distanceMiles } from './geo';
import type { TripSchedEntry } from './plan';

export type LatLon = [number, number];
const KM = 1.609344;
export const kmBetween = (a: LatLon, b: LatLon) => distanceMiles(a, b) * KM;

export interface RoutePoint { ll: LatLon; km: number }
export interface Route { points: RoutePoint[]; km: number; seconds: number }

/** A route from OSRM's GeoJSON coordinates ([lon, lat] pairs). */
export function routeFromOsrm(json: unknown): Route {
  const r = (json as { code?: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] })?.routes?.[0];
  if (!r) throw new Error((json as { message?: string })?.message || 'No route found between those places');
  const pts: RoutePoint[] = [];
  let km = 0;
  for (const [lon, lat] of r.geometry.coordinates) {
    const ll: LatLon = [lat, lon];
    if (pts.length) km += kmBetween(pts[pts.length - 1].ll, ll);
    pts.push({ ll, km });
  }
  // Scale the summed straight segments to OSRM's road distance so positions along the way line up with it.
  const k = km > 0 ? r.distance / 1000 / km : 1;
  for (const p of pts) p.km *= k;
  return { points: pts, km: r.distance / 1000, seconds: r.duration };
}

/** Points about every `stepKm` along the route (always keeping the ends). */
export function resample(route: Route, stepKm: number): RoutePoint[] {
  const out: RoutePoint[] = [];
  let next = 0;
  for (const p of route.points) if (p.km >= next) { out.push(p); next = p.km + stepKm; }
  const last = route.points[route.points.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** Boxes (west, south, east, north) that cover a corridor `corridorKm` either side of the route, each at most `maxDeg` across. */
export function corridorBoxes(route: Route, corridorKm: number, maxDeg = 1): [number, number, number, number][] {
  const boxes: [number, number, number, number][] = [];
  const pad = (lat: number) => [corridorKm / 111, corridorKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))];
  let cur: [number, number, number, number] | null = null;
  for (const p of resample(route, Math.max(2, corridorKm / 2))) {
    const [dLat, dLon] = pad(p.ll[0]);
    const b: [number, number, number, number] = [p.ll[1] - dLon, p.ll[0] - dLat, p.ll[1] + dLon, p.ll[0] + dLat];
    if (!cur) { cur = b; continue; }
    const grown: [number, number, number, number] = [Math.min(cur[0], b[0]), Math.min(cur[1], b[1]), Math.max(cur[2], b[2]), Math.max(cur[3], b[3])];
    if (grown[2] - grown[0] > maxDeg || grown[3] - grown[1] > maxDeg) { boxes.push(cur); cur = b; } else cur = grown;
  }
  if (cur) boxes.push(cur);
  return boxes;
}

/** Where a place is relative to the route: how far along (km) and how far off it (km). */
export function placeOnRoute(route: Route, ll: LatLon): { alongKm: number; offKm: number } {
  let best = { alongKm: 0, offKm: Infinity };
  const pts = route.points;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    // Project onto the segment in a local flat frame (fine at these distances).
    const kx = Math.cos((a.ll[0] * Math.PI) / 180) * 111, ky = 111;
    const ax = a.ll[1] * kx, ay = a.ll[0] * ky, bx = b.ll[1] * kx, by = b.ll[0] * ky, px = ll[1] * kx, py = ll[0] * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (off < best.offKm) best = { alongKm: a.km + t * (b.km - a.km), offKm: off };
  }
  return best;
}

export interface TripRef { sig: string; ref: string; name: string; ll: LatLon; alongKm: number; offKm: number; grid?: string }

/** Spothole references (from any of the boxes) within the corridor, in order along the way, without repeats. */
export function refsAlong(route: Route, raw: unknown[], corridorKm: number, programs: string[]): TripRef[] {
  const seen = new Set<string>();
  const out: TripRef[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const sig = String(r.activity ?? ''), ref = String(r.id ?? '');
    if (!programs.includes(sig) || !ref || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
    const key = `${sig}|${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const ll: LatLon = [r.latitude, r.longitude];
    const p = placeOnRoute(route, ll);
    if (p.offKm > corridorKm) continue;
    out.push({ sig, ref, name: String(r.name ?? '').trim(), ll, alongKm: p.alongKm, offKm: p.offKm, grid: typeof r.grid === 'string' ? r.grid : undefined });
  }
  return out.sort((a, b) => a.alongKm - b.alongKm);
}

/**
 * A stop on the trip. `ll` is where you'll actually set up; when you've moved it (a reference like a national forest
 * has one point for a big area), `refLl` keeps the reference's own point.
 */
export interface TripStop extends TripRef { stayMin: number; refLl?: LatLon }
/** Move a stop to where you'll set up; moving it back onto (within 50 m of) the reference's point clears the move. */
export function moveStop<T extends TripStop>(s: T, ll: LatLon, route: Route | null, dest?: LatLon): T {
  const refLl = s.refLl ?? s.ll;
  const back = kmBetween(refLl, ll) < 0.05;
  const out = { ...s, ll: back ? refLl : ll, refLl: back ? undefined : refLl };
  if (route) { const p = placeOnRoute(route, out.ll); out.alongKm = p.alongKm; out.offKm = p.offKm; }
  else if (dest) out.offKm = kmBetween(dest, out.ll);
  return out;
}
export interface StopTimes { arrive: Date; leave: Date; driveMin: number; group: number }

/** Stops this close together (km) are one site: activated at the same time (a 2-fer, 3-fer…). */
export const SAME_SITE_KM = 0.5;
/** Stops in order grouped into sites: each run of stops within SAME_SITE_KM of the run's first stop. */
export function groupStops<T extends TripStop>(stops: T[], km = SAME_SITE_KM): number[][] {
  const groups: number[][] = [];
  stops.forEach((s, i) => {
    const g = groups[groups.length - 1];
    if (g && kmBetween(stops[g[0]].ll, s.ll) <= km) g.push(i); else groups.push([i]);
  });
  return groups;
}

/**
 * Arrival and leaving times for the chosen stops: the route's average speed for the road, plus the detour off the
 * route and back at 50 km/h, plus the time you stay. Stops at the same site are activated together: one drive, one
 * detour, and the longest of their stays.
 */
export function stopTimes(route: Route, depart: Date, stops: TripStop[], nights: Night[] = []): { times: StopTimes[]; arriveDest: Date; nightTimes: NightTime[] } {
  const kmh = route.seconds > 0 ? route.km / (route.seconds / 3600) : 80;
  let t = depart.getTime(), at = 0;
  const times: StopTimes[] = new Array(stops.length);
  // Overnight stops along the way: drive there, then set off again the next morning.
  const ns = nights.map((n) => ({ n, k: placeOnRoute(route, n.ll).alongKm })).sort((a, b) => a.k - b.k);
  const nightTimes: NightTime[] = [];
  let ni = 0;
  const sleepBefore = (k: number) => {
    while (ni < ns.length && ns[ni].k <= k) {
      const { n, k: nk } = ns[ni++];
      t += ((nk - at) / kmh) * 3600_000; at = nk;
      const arrive = new Date(t), leave = leaveAfterNight(arrive, n);
      nightTimes.push({ night: n, arrive, leave });
      t = leave.getTime();
    }
  };
  groupStops(stops).forEach((g, gi) => {
    const s = stops[g[0]];
    sleepBefore(s.alongKm);
    const detourMin = (s.offKm / 50) * 60;
    const driveMin = ((s.alongKm - at) / kmh) * 60 + detourMin;
    t += driveMin * 60_000;
    const arrive = new Date(t);
    const stay = Math.max(...g.map((i) => stops[i].stayMin));
    t += stay * 60_000 + detourMin * 60_000; // stay, then back to the route
    const leave = new Date(t);
    g.forEach((i, k) => { times[i] = { arrive, leave, driveMin: k ? 0 : Math.round(driveMin), group: gi }; });
    at = s.alongKm;
  });
  sleepBefore(Infinity);
  t += ((route.km - at) / kmh) * 3600_000;
  return { times, arriveDest: new Date(t), nightTimes };
}
/** A night on the way (a trip with several travel days each way): where, and when you set off again (local "HH:MM"). */
/** A stop for the night on the way: you set off again at `leave` (HH:MM) the next morning, or on `day` (YYYY-MM-DD) if set. */
export interface Night { ll: LatLon; name: string; leave: string; day?: string }
export interface NightTime { night: Night; arrive: Date; leave: Date }
/** When you set off again after a night: on the day you picked (never before you get there), else the next morning. */
export function leaveAfterNight(arrive: Date, n: Night): Date {
  if (n.day && /^\d{4}-\d{2}-\d{2}$/.test(n.day)) {
    const [y, mo, d] = n.day.split('-').map(Number), [h, m] = (n.leave || '08:00').split(':').map(Number);
    const t = new Date(y, mo - 1, d, h || 0, m || 0);
    return t.getTime() > arrive.getTime() ? t : arrive;
  }
  return nextMorning(arrive, n.leave);
}
/** The next morning's start after arriving: the day after at `hhmm`, or the same day if you arrive after midnight. */
export function nextMorning(arrive: Date, hhmm: string): Date {
  const [h, m] = (hhmm || '08:00').split(':').map(Number);
  const d = new Date(arrive.getFullYear(), arrive.getMonth(), arrive.getDate(), h || 0, m || 0);
  if (d.getTime() <= arrive.getTime() + 4 * 3600_000) d.setDate(d.getDate() + 1);
  return d;
}
/** Route points in order: via points and overnight stops, by distance from the start. */
export function orderedWaypoints(from: LatLon, vias: LatLon[], nights: Night[]): LatLon[] {
  return [...vias, ...nights.map((n) => n.ll)].map((ll) => ({ ll, k: kmBetween(from, ll) })).sort((a, b) => a.k - b.k).map((p) => p.ll);
}

const llStr = (ll: LatLon) => `${ll[0].toFixed(5)},${ll[1].toFixed(5)}`;
/**
 * Google Maps directions links (https://developers.google.com/maps/documentation/urls): at most 9 stops each, so a
 * long trip becomes several legs, each starting where the last one ended.
 */
export function googleMapsLinks(origin: LatLon, dest: LatLon, stops: LatLon[], perLink = 9): string[] {
  const legs: { from: LatLon; to: LatLon; via: LatLon[] }[] = [];
  let from = origin, rest = stops.slice();
  while (rest.length > perLink) {
    const via = rest.slice(0, perLink - 1), to = rest[perLink - 1];
    legs.push({ from, to, via });
    from = to; rest = rest.slice(perLink);
  }
  legs.push({ from, to: dest, via: rest });
  return legs.map((l) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(llStr(l.from))}&destination=${encodeURIComponent(llStr(l.to))}${l.via.length ? `&waypoints=${encodeURIComponent(l.via.map(llStr).join('|'))}` : ''}&travelmode=driving`);
}

const x = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
export interface GpxLeg { name: string; route: Route; stops: (TripStop & { arrive?: Date })[]; from: { ll: LatLon; name: string }; to: { ll: LatLon; name: string } }
/** A GPX file with a route per leg (going, coming back) and a waypoint for each stop, for Garmin, OsmAnd, Gaia and the like. */
export function tripGpx(name: string, legs: GpxLeg[], extra: { ll: LatLon; name: string; desc: string; time?: Date }[] = []): string {
  const wpt = (ll: LatLon, n: string, desc = '', t?: Date) => `  <wpt lat="${ll[0].toFixed(6)}" lon="${ll[1].toFixed(6)}"><name>${x(n)}</name>${desc ? `<desc>${x(desc)}</desc>` : ''}${t ? `<time>${t.toISOString()}</time>` : ''}</wpt>`;
  const ends = new Map<string, string>();
  for (const l of legs) for (const e of [l.from, l.to]) ends.set(`${e.ll[0].toFixed(5)},${e.ll[1].toFixed(5)}`, wpt(e.ll, e.name));
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="DitDahDeck" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${x(name)}</name></metadata>
${[...ends.values()].join('\n')}
${legs.flatMap((l) => l.stops.map((s) => wpt(s.ll, `${s.ref} ${s.name}`.trim(), `${s.sig} activation, ${s.stayMin} min (${l.name})`, s.arrive))).join('\n')}
${extra.map((e) => wpt(e.ll, e.name, e.desc, e.time)).join('\n')}
${legs.map((l) => `  <rte><name>${x(l.name)}</name>
${resample(l.route, 2).map((p) => `    <rtept lat="${p.ll[0].toFixed(6)}" lon="${p.ll[1].toFixed(6)}"/>`).join('\n')}
  </rte>`).join('\n')}
</gpx>
`;
}

// ---- Shaping the route: points it must pass through ("via" points) ----
/** OSRM's route request through the start, the via points and the end. */
export const osrmUrl = (pts: LatLon[]) => `https://router.project-osrm.org/route/v1/driving/${pts.map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(';')}?overview=full&geometries=geojson`;
/**
 * Where a new via point goes among the others: in order along the current route. `from` is where on the route it
 * was picked up (when the route is dragged, the point lands somewhere else).
 */
export function insertVia(route: Route, vias: LatLon[], ll: LatLon, from: LatLon = ll): LatLon[] {
  const at = placeOnRoute(route, from).alongKm;
  const pos = vias.map((v) => placeOnRoute(route, v).alongKm);
  let i = pos.findIndex((k) => k > at);
  if (i < 0) i = vias.length;
  return [...vias.slice(0, i), ll, ...vias.slice(i)];
}
/** The fixed points either side of a spot on the route (start, via points, end), for the line shown while dragging. */
export function neighbours(route: Route, ends: [LatLon, LatLon], vias: LatLon[], at: LatLon): [LatLon, LatLon] {
  const k = placeOnRoute(route, at).alongKm;
  const pts = [{ ll: ends[0], k: -1 }, ...vias.map((v) => ({ ll: v, k: placeOnRoute(route, v).alongKm })), { ll: ends[1], k: Infinity }];
  let prev = pts[0], next = pts[pts.length - 1];
  for (const p of pts) { if (p.k <= k && p.k >= prev.k) prev = p; if (p.k > k && p.k < next.k) next = p; }
  return [prev.ll, next.ll];
}
/** Google Maps waypoints for a leg: the stops and via points in order along the way. */
export function legWaypoints(route: Route, stops: TripStop[], vias: LatLon[]): LatLon[] {
  return [...stops.map((s) => ({ ll: s.ll, k: s.alongKm })), ...vias.map((v) => ({ ll: v, k: placeOnRoute(route, v).alongKm }))].sort((a, b) => a.k - b.k).map((p) => p.ll);
}

/** Each stop's planned times, grouped into sites (references activated together). */
export interface TimedStop { stop: TripStop; arrive: Date; leave: Date; part: string }
export function tripSched(items: TimedStop[], km = SAME_SITE_KM): TripSchedEntry[] {
  const out: { first: TimedStop; all: TimedStop[] }[] = [];
  for (const it of items) {
    const g = out.find((x) => x.first.part === it.part && Math.abs(x.first.arrive.getTime() - it.arrive.getTime()) < 60_000 && kmBetween(x.first.stop.ll, it.stop.ll) <= km);
    if (g) g.all.push(it); else out.push({ first: it, all: [it] });
  }
  return out.map(({ first, all }) => ({
    key: `${first.part}:${first.stop.sig}|${first.stop.ref}`,
    refs: all.map((x) => ({ sig: x.stop.sig, ref: x.stop.ref, name: x.stop.name })),
    lat: first.stop.ll[0], lon: first.stop.ll[1], grid: first.stop.refLl ? undefined : first.stop.grid,
    start: first.arrive.toISOString(), minutes: Math.max(...all.map((x) => Math.round((x.leave.getTime() - x.arrive.getTime()) / 60_000))),
    moved: !!first.stop.refLl,
  }));
}

export interface SavedLeg { from: { ll: LatLon; name: string }; to: { ll: LatLon; name: string }; depart: string; vias: LatLon[]; stops: TripStop[]; nights?: Night[] }
export interface SavedTrip {
  id: string; name: string; corridorKm: number; programs: string[];
  /** Days at the destination: the circle searched and the stops picked, each with its day. */
  stay?: { radiusKm: number; stops: StayStop[]; days?: Record<string, DayPlan> };
  /** Going, and (for a round trip) coming back. */
  legs: SavedLeg[]; sameWayBack?: boolean;
  /** Active: its activations show in Schedules (worked out when the trip is saved). */
  active?: boolean; sched?: TripSchedEntry[];
  // Trips saved before round trips (0.38): one leg.
  from?: { ll: LatLon; name: string }; to?: { ll: LatLon; name: string }; depart?: string; stops?: TripStop[];
}
/** A saved trip in the current shape (older one-way trips become a single leg). */
export function tripLegs(t: SavedTrip): SavedLeg[] {
  if (t.legs?.length) return t.legs;
  return t.from && t.to ? [{ from: t.from, to: t.to, depart: t.depart ?? new Date().toISOString(), vias: [], stops: t.stops ?? [] }] : [];
}
const KEY = 'ditdahdeck.trips.v1';
export function loadTrips(): SavedTrip[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }
export function saveTrips(t: SavedTrip[]) { try { localStorage.setItem(KEY, JSON.stringify(t.slice(-20))); } catch { /* full */ } }

export { SCHEDULE_SITES, sitesFor } from './schedule';
/** The text to paste into the program's alert form. */
export function scheduleText(s: TripStop, arrive: Date, leave: Date, call: string, freqs: string): string {
  const z = (d: Date) => `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
  return `${call} · ${s.sig} ${s.ref}${s.name ? ` (${s.name})` : ''} · ${z(arrive)} to ${z(leave)}${freqs ? ` · ${freqs}` : ''}`;
}

// ---- Days at the destination (a round trip with days between going and coming back) ----
/** The calendar days (local, yyyy-mm-dd) from arriving to leaving again, both included. */
export function stayDays(arrive: Date, leave: Date): string[] {
  const out: string[] = [];
  const d = new Date(arrive.getFullYear(), arrive.getMonth(), arrive.getDate());
  const end = new Date(leave.getFullYear(), leave.getMonth(), leave.getDate());
  for (let i = 0; d <= end && i < 60; i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    d.setDate(d.getDate() + 1);
  }
  return out;
}
/** The search box (west, south, east, north) for a circle around the destination. */
export function circleBox(c: LatLon, radiusKm: number): [number, number, number, number] {
  const dLat = radiusKm / 111, dLon = radiusKm / (111 * Math.max(0.2, Math.cos((c[0] * Math.PI) / 180)));
  return [c[1] - dLon, c[0] - dLat, c[1] + dLon, c[0] + dLat];
}
/** References within the circle, nearest first. `offKm` is the distance from the destination. */
export function refsNear(raw: unknown[], c: LatLon, radiusKm: number, programs: string[]): TripRef[] {
  const seen = new Set<string>();
  const out: TripRef[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const sig = String(r.activity ?? ''), ref = String(r.id ?? '');
    if (!programs.includes(sig) || !ref || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
    if (seen.has(`${sig}|${ref}`)) continue;
    seen.add(`${sig}|${ref}`);
    const ll: LatLon = [r.latitude, r.longitude];
    const km = kmBetween(c, ll);
    if (km > radiusKm) continue;
    out.push({ sig, ref, name: String(r.name ?? '').trim(), ll, alongKm: 0, offKm: km, grid: typeof r.grid === 'string' ? r.grid : undefined });
  }
  return out.sort((a, b) => a.offKm - b.offKm);
}
export interface StayStop extends TripStop { day: string; time: string }
/** When a stop on a day at the destination starts and ends, and the drive out to it (roads: about 1.3 × straight line at 60 km/h). */
export function stayTimes(s: StayStop): { arrive: Date; leave: Date; driveMin: number } {
  const arrive = new Date(`${s.day}T${s.time || '09:00'}`);
  return { arrive, leave: new Date(arrive.getTime() + s.stayMin * 60_000), driveMin: Math.round(((s.offKm * 1.3) / 60) * 60) };
}

/** Stops on days at the destination grouped into sites: same day, same start time and within SAME_SITE_KM. */
export function groupStay(stops: StayStop[], km = SAME_SITE_KM): number[][] {
  const groups: number[][] = [];
  stops.forEach((s, i) => {
    const g = groups.find((x) => { const f = stops[x[0]]; return f.day === s.day && f.time === s.time && kmBetween(f.ll, s.ll) <= km; });
    if (g) g.push(i); else groups.push([i]);
  });
  return groups;
}
/** Where a dragged stop lands: on another picked stop's spot if it's dropped within SAME_SITE_KM of it. */
export function snapToStop(ll: LatLon, others: { ll: LatLon }[], km = SAME_SITE_KM): LatLon | null {
  let best: LatLon | null = null, bd = km;
  for (const o of others) { const dd = kmBetween(o.ll, ll); if (dd <= bd) { bd = dd; best = o.ll; } }
  return best;
}

// ---- A day at the destination driven as a loop: from where you're staying, stop to stop in your order, and back ----
export interface DayLeg { min: number; km: number }
export interface DayPlan { routed: boolean; start: string }
/** Drive times for the loop from OSRM's route legs (base → each stop → base). */
export function legsFromOsrm(json: unknown): DayLeg[] {
  const r = (json as { routes?: { legs: { duration: number; distance: number }[] }[] })?.routes?.[0];
  if (!r) throw new Error('No route for that day');
  return r.legs.map((l) => ({ min: l.duration / 60, km: l.distance / 1000 }));
}
/** When OSRM can't be reached: roads about 1.3 × the straight line, at 60 km/h. */
export function estimateLegs(base: LatLon, stops: { ll: LatLon }[]): DayLeg[] {
  const pts = [base, ...stops.map((s) => s.ll), base];
  return pts.slice(1).map((p, i) => { const km = kmBetween(pts[i], p) * 1.3; return { min: (km / 60) * 60, km }; });
}
/**
 * Times through the day: leave at `start`, drive to each stop in order, stay, move on, and drive back. Stops next to
 * each other at the same site are activated together (one arrival, the longest stay).
 */
export function dayTimes(start: Date, stops: TripStop[], legs: DayLeg[]): { times: { arrive: Date; leave: Date; driveMin: number; driveKm: number }[]; back: Date; driveMin: number; driveKm: number } {
  let t = start.getTime(), totMin = 0, totKm = 0;
  const times: { arrive: Date; leave: Date; driveMin: number; driveKm: number }[] = new Array(stops.length);
  for (const g of groupStops(stops)) {
    const leg = legs[g[0]] ?? { min: 0, km: 0 };
    t += leg.min * 60_000; totMin += leg.min; totKm += leg.km;
    const arrive = new Date(t);
    t += Math.max(...g.map((i) => stops[i].stayMin)) * 60_000;
    const leave = new Date(t);
    g.forEach((i, k) => { times[i] = { arrive, leave, driveMin: k ? 0 : Math.round(leg.min), driveKm: k ? 0 : leg.km }; });
  }
  const home = legs[stops.length] ?? { min: 0, km: 0 };
  t += home.min * 60_000; totMin += home.min; totKm += home.km;
  return { times, back: new Date(t), driveMin: Math.round(totMin), driveKm: totKm };
}
/** A sensible order for the day: always on to the nearest site not yet visited (stops at one site stay together). */
export function bestOrder<T extends TripStop>(base: LatLon, stops: T[]): T[] {
  const sites: T[][] = [];
  for (const s of stops) { const g = sites.find((x) => kmBetween(x[0].ll, s.ll) <= SAME_SITE_KM); if (g) g.push(s); else sites.push([s]); }
  const out: T[] = [];
  let here = base;
  while (sites.length) {
    let bi = 0;
    sites.forEach((g, i) => { if (kmBetween(here, g[0].ll) < kmBetween(here, sites[bi][0].ll)) bi = i; });
    const [g] = sites.splice(bi, 1);
    out.push(...g); here = g[0].ll;
  }
  return out;
}
