// Thunderstorm warning (Jan 2027): Open-Meteo thunder codes now or within two hours, NWS storm alerts first, honest
// wording (a forecast, never "a strike seen").
import assert from 'node:assert/strict';
import { inNwsArea, isThunderCode, nowcastUrl, nwsAlertsUrl, parseNowcast, parseNwsAlerts, thunderMessage } from '../src/thunder';

const now = Date.UTC(2027, 6, 1, 20, 0);
const s = now / 1000;
assert.ok(isThunderCode(95) && isThunderCode(96) && isThunderCode(99) && !isThunderCode(80) && !isThunderCode(null));
assert.match(nowcastUrl(33.51, -112.07), /api\.open-meteo\.com.*current=weather_code.*minutely_15=weather_code/);
assert.match(nwsAlertsUrl(33.51, -112.07), /api\.weather\.gov\/alerts\/active\?point=33\.5100,-112\.0700/);
assert.ok(inNwsArea(33.5, -112) && !inNwsArea(48.8, 2.3) && !inNwsArea(-33.9, 18.4));

assert.deepEqual(parseNowcast({ current: { weather_code: 95 } }, now), { now: true, soon: now });
const soon = parseNowcast({ current: { weather_code: 3 }, minutely_15: { time: [s, s + 900, s + 1800, s + 2700], weather_code: [3, 3, 95, 96] }, hourly: { time: [s, s + 3600], weather_code: [3, 95] } }, now);
assert.deepEqual(soon, { now: false, soon: now + 1800_000 });
assert.deepEqual(parseNowcast({ current: { weather_code: 2 }, hourly: { time: [s + 3 * 3600], weather_code: [95] } }, now), { now: false, soon: null }, 'past two hours: nothing');
assert.deepEqual(parseNowcast(null, now), { now: false, soon: null });

const alerts = parseNwsAlerts({ features: [
  { properties: { event: 'Heat Advisory', headline: 'hot' } },
  { properties: { event: 'Severe Thunderstorm Watch', ends: '2027-07-01T23:00:00Z' } },
  { properties: { event: 'Special Weather Statement', headline: 'Strong thunderstorm near Phoenix', expires: '2027-07-01T21:00:00Z' } },
  { properties: { event: 'Severe Thunderstorm Warning', ends: '2027-07-01T21:15:00Z' } },
  { properties: { event: 'Special Weather Statement', headline: 'Blowing dust' } },
] });
assert.deepEqual(alerts.map((a) => a.event), ['Severe Thunderstorm Warning', 'Severe Thunderstorm Watch', 'Special Weather Statement']);

const m1 = thunderMessage(soon, alerts, now)!;
assert.match(m1.text, /Severe Thunderstorm Warning until .* \(National Weather Service\)/);
const m2 = thunderMessage(soon, [], now)!;
assert.match(m2.text, /forecast .* in about 30 minutes \(Open-Meteo\)/);
assert.match(thunderMessage({ now: false, soon: now + 600_000 }, [], now)!.text, /within 20 minutes/);
assert.match(thunderMessage({ now: true, soon: now }, [], now)!.text, /forecast at your location now/);
assert.equal(thunderMessage({ now: false, soon: null }, [], now), null);
for (const m of [m1, m2]) assert.doesNotMatch(m.text, /strike|detected|lightning seen/i, 'never claims a strike');
assert.notEqual(m1.key, m2.key);
console.log('PASS  Thunderstorm warning: Open-Meteo thunder codes, NWS alerts first, honest wording');
