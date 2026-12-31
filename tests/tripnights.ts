// Trips with several travel days: a night on the way stops the clock until the next morning.
import assert from 'node:assert/strict';
import { nextMorning, orderedWaypoints, stopTimes, type Route } from '../src/trip';
// A straight 1000 km route north along a meridian, 10 h of driving (100 km/h).
const pts = Array.from({ length: 101 }, (_, i) => ({ ll: [30 + i * 0.09, -110] as [number, number], km: i * 10 }));
const route: Route = { points: pts, km: 1000, seconds: 36_000 };
const depart = new Date(2027, 0, 5, 8, 0);
const night = { ll: [30 + 50 * 0.09, -110] as [number, number], name: 'Halfway', leave: '07:30' };
const stop = { sig: 'POTA', ref: 'US-0001', name: 'Park', ll: [30 + 70 * 0.09, -110] as [number, number], alongKm: 700, offKm: 0, stayMin: 60 };
const r = stopTimes(route, depart, [stop], [night]);
assert.equal(r.nightTimes.length, 1);
assert.equal(r.nightTimes[0].arrive.getHours(), 13, 'reach the night stop after 5 h');
assert.equal(r.nightTimes[0].leave.getDate(), 6); assert.equal(r.nightTimes[0].leave.getHours(), 7); assert.equal(r.nightTimes[0].leave.getMinutes(), 30);
assert.equal(r.times[0].arrive.getDate(), 6, 'the stop after the night is on day 2');
assert.equal(r.times[0].arrive.getHours(), 9, '07:30 + 2 h of driving');
assert.equal(r.arriveDest.getDate(), 6);
// No nights: one day, as before.
assert.equal(stopTimes(route, depart, [stop]).times[0].arrive.getHours(), 15);
// Arriving after midnight: off again the same morning.
assert.equal(nextMorning(new Date(2027, 0, 6, 1, 0), '08:00').getDate(), 6);
assert.equal(nextMorning(new Date(2027, 0, 5, 21, 0), '08:00').getDate(), 6);
assert.deepEqual(orderedWaypoints([0, 0], [[3, 0]], [{ ll: [1, 0], name: 'n', leave: '08:00' }]), [[1, 0], [3, 0]]);
console.log('PASS  trips with nights on the way (several travel days)');

// A travel day can set off on a day you pick (never before you arrive); otherwise the next morning.
{
  const { leaveAfterNight } = await import('../src/trip');
  const arrive = new Date(2027, 0, 5, 18, 0);
  assert.equal(leaveAfterNight(arrive, { ll: [0, 0], name: 'X', leave: '09:30', day: '2027-01-07' }).getTime(), new Date(2027, 0, 7, 9, 30).getTime());
  assert.equal(leaveAfterNight(arrive, { ll: [0, 0], name: 'X', leave: '09:30', day: '2027-01-04' }).getTime(), arrive.getTime());
  assert.equal(leaveAfterNight(arrive, { ll: [0, 0], name: 'X', leave: '09:30' }).getDate(), 6);
  console.log('PASS  a travel day sets off on the day picked (two nights there), not before arriving, else the next morning');
}
