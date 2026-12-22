// Trip planner: references along a route (Chandler AZ → Flagstaff), times, Google Maps links and GPX.
import { readFileSync } from 'node:fs';
import { corridorBoxes, googleMapsLinks, insertVia, legWaypoints, neighbours, osrmUrl, placeOnRoute, refsAlong, routeFromOsrm, stopTimes, tripGpx, tripLegs, type TripStop } from '../src/trip';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const route = routeFromOsrm(JSON.parse(readFileSync(new URL('./fixtures-osrm.json', import.meta.url), 'utf8')));
ok(Math.abs(route.km - 326.4) < 1 && route.points.length > 5, `route ${route.km.toFixed(0)} km, ${Math.round(route.seconds / 60)} min`);
ok(Math.abs(route.points.at(-1)!.km - route.km) < 0.01, 'positions along the route add up to the road distance');
const boxes = corridorBoxes(route, 10);
ok(boxes.length >= 2 && boxes.every((b) => b[2] - b[0] <= 1.01 && b[3] - b[1] <= 1.01), `${boxes.length} search boxes, each at most 1°`);
const start = placeOnRoute(route, [33.22, -111.84]);
ok(start.alongKm < 1 && start.offKm < 1, 'the start is at 0 km');
const raw = JSON.parse(readFileSync(new URL('./fixtures-refs.json', import.meta.url), 'utf8'));
const refs = refsAlong(route, [...raw, ...raw], 15, ['POTA', 'SOTA']);
ok(refs.length > 0 && refs.every((r) => r.offKm <= 15) && refs.every((r, i) => !i || r.alongKm >= refs[i - 1].alongKm), `${refs.length} references within 15 km, in order along the way`);
ok(new Set(refs.map((r) => r.ref)).size === refs.length, 'no repeats');
const stops: TripStop[] = refs.slice(0, 2).map((r) => ({ ...r, stayMin: 60 }));
const t = stopTimes(route, new Date('2026-12-26T15:00:00Z'), stops);
const driveOnly = route.seconds * 1000;
ok(t.times[0].arrive > new Date('2026-12-26T15:00:00Z') && t.arriveDest.getTime() - Date.parse('2026-12-26T15:00:00Z') >= driveOnly + 120 * 60_000, 'times add the drive, stays and detours');
const links = googleMapsLinks([33.22, -111.84], [35.2, -112.07], Array.from({ length: 20 }, (_, i) => [34 + i * 0.05, -111.9] as [number, number]));
ok(links.length === 3 && links.every((l) => l.startsWith('https://www.google.com/maps/dir/?api=1&origin=')) && decodeURIComponent(links[0]).split('|').length === 8, `20 stops make ${links.length} Google Maps links of up to 9 stops`);
ok(decodeURIComponent(links[1]).includes('origin=34.40000,-111.90000'), 'each leg starts where the last ended');
const home = { ll: [33.22, -111.84] as [number, number], name: 'Home' }, flag = { ll: [35.2, -112.07] as [number, number], name: 'Flagstaff' };
const gpx = tripGpx('Test & trip', [{ name: 'Going', route, stops, from: home, to: flag }, { name: 'Coming back', route, stops: stops.slice(0, 1), from: flag, to: home }]);
ok((gpx.match(/<rte>/g) ?? []).length === 2 && gpx.includes('Test &amp; trip') && (gpx.match(/<wpt /g) ?? []).length === 5, 'GPX with a route per leg, home and destination once each, and every stop');
// Shaping the route
const mid = route.points[Math.floor(route.points.length / 2)].ll, early = route.points[Math.floor(route.points.length / 5)].ll, late = route.points[Math.floor(route.points.length * 0.8)].ll;
const v = insertVia(route, insertVia(route, [late], early), mid);
ok(v[0] === early && v[1] === mid && v[2] === late, 'via points go in order along the route');
const off: [number, number] = [mid[0], mid[1] + 0.3];
const v2 = insertVia(route, [early, late], off, mid);
ok(v2[1] === off, 'a dragged point goes where it was picked up on the route, not where it was dropped');
const nb = neighbours(route, [home.ll, flag.ll], [early, late], mid);
ok(nb[0] === early && nb[1] === late, 'the dashed line while dragging runs from the points either side');
ok(osrmUrl([home.ll, mid, flag.ll]).includes(`;${mid[1].toFixed(5)},${mid[0].toFixed(5)};`), 'the route request goes through the via points');
const wp = legWaypoints(route, stops, [mid]);
ok(wp.length === 3 && wp.indexOf(mid) >= 0, 'Google Maps gets stops and via points in order');
ok(tripLegs({ id: '1', name: 'old', corridorKm: 10, programs: ['POTA'], legs: undefined as never, from: home, to: flag, depart: '2026-12-26T15:00:00Z', stops }).length === 1, 'one-way trips saved before round trips still load');
{
  const { stayDays, circleBox, refsNear, stayTimes } = await import('../src/trip');
  const days = stayDays(new Date(2026, 11, 23, 15, 30), new Date(2026, 11, 26, 9, 0));
  ok(days.join() === '2026-12-23,2026-12-24,2026-12-25,2026-12-26', `days at the destination: ${days.join(', ')}`);
  ok(stayDays(new Date(2026, 11, 23, 15), new Date(2026, 11, 23, 18)).length === 1, 'same day: one day');
  const box = circleBox([35.2, -111.65], 40);
  ok(box[3] - box[1] < 0.75 && box[2] - box[0] > box[3] - box[1], 'circle search box');
  const near = refsNear(raw, [35.2, -111.65], 40, ['POTA', 'SOTA']);
  ok(near.length > 0 && near.every((r, i) => r.offKm <= 40 && (!i || r.offKm >= near[i - 1].offKm)), `${near.length} references within 40 km of Flagstaff, nearest first`);
  const st = stayTimes({ ...near[0], stayMin: 90, day: '2026-12-24', time: '10:00' });
  ok(st.leave.getTime() - st.arrive.getTime() === 90 * 60_000 && st.arrive.getHours() === 10, 'times on a day at the destination');
}
{
  const { groupStops, stopTimes: st2, groupStay, snapToStop } = await import('../src/trip');
  const a = { ...refs[3], stayMin: 45 }, b = { ...refs[3], sig: 'WWFF', ref: 'KFF-0001', stayMin: 60, ll: [refs[3].ll[0] + 0.001, refs[3].ll[1]] as [number, number] }, c = { ...refs[8], stayMin: 30 };
  const list = [a, b, c].sort((x, y) => x.alongKm - y.alongKm);
  const g = groupStops(list);
  ok(g.length === 2 && g.some((x) => x.length === 2), 'two references at one spot are one site');
  const tt = st2(route, new Date('2026-12-26T15:00:00Z'), list);
  const ia = list.indexOf(a), ib = list.indexOf(b);
  ok(tt.times[ia].arrive.getTime() === tt.times[ib].arrive.getTime() && tt.times[ia].leave.getTime() === tt.times[ib].leave.getTime(), 'activated together: same arrival and leaving');
  ok(tt.times[ia].leave.getTime() - tt.times[ia].arrive.getTime() >= 60 * 60_000 && tt.times[ia].leave.getTime() - tt.times[ia].arrive.getTime() < 75 * 60_000, 'the site takes the longest stay (60 min), not both');
  ok(Math.min(tt.times[ia].driveMin, tt.times[ib].driveMin) === 0, 'no drive between them');
  const sep = st2(route, new Date('2026-12-26T15:00:00Z'), [a, { ...b, ll: [a.ll[0] + 0.05, a.ll[1]] as [number, number] }]);
  ok(sep.times[1].arrive > sep.times[0].leave, 'a few km apart: one after the other');
  ok(groupStay([{ ...a, day: 'd', time: '09:00' }, { ...b, day: 'd', time: '09:00' }, { ...b, day: 'd', time: '13:00' }]).length === 2, 'at the destination: same day, time and spot are one site');
  ok(snapToStop([a.ll[0] + 0.002, a.ll[1]], [a]) === a.ll && snapToStop([a.ll[0] + 0.1, a.ll[1]], [a]) === null, 'dropping near another stop snaps onto it');
}
{
  const { dayTimes, estimateLegs, bestOrder } = await import('../src/trip');
  const base: [number, number] = [36.17, -115.14];
  const mk = (ref: string, ll: [number, number], stayMin = 60) => ({ sig: 'POTA', ref, name: ref, ll, alongKm: 0, offKm: 0, stayMin });
  const A = mk('A', [36.30, -115.14]), B = mk('B', [36.20, -115.14]), B2 = { ...mk('B2', [36.2001, -115.1401], 90), sig: 'WWFF' }, C = mk('C', [36.40, -115.14]);
  const order = bestOrder(base, [A, C, B, B2]);
  ok(order.map((x) => x.ref).join() === 'B,B2,A,C', `best order: nearest first, the same site kept together (${order.map((x) => x.ref).join(' → ')})`);
  const legs = estimateLegs(base, order);
  ok(legs.length === 5 && legs[1].km < 0.1, 'estimated legs: base, each stop, back (no drive within a site)');
  const dt = dayTimes(new Date('2027-02-09T08:00:00'), order, legs);
  ok(dt.times[0].arrive.getTime() === dt.times[1].arrive.getTime() && dt.times[1].leave.getTime() - dt.times[1].arrive.getTime() === 90 * 60_000, 'a site on the loop: together, longest stay');
  ok(dt.times[2].arrive.getTime() > dt.times[1].leave.getTime() && dt.times[3].arrive.getTime() > dt.times[2].leave.getTime(), 'stops follow one another with the drive between');
  ok(dt.back.getTime() > dt.times[3].leave.getTime() && dt.driveKm > 50, `back at base after the last stop; ${dt.driveKm.toFixed(0)} km, ${dt.driveMin} min of driving`);
}
if (failed) process.exit(1);
console.log('All trip tests passed');
