// The activation weather (src/weather.ts): the request, the activation's hours, the summary and warnings.
import assert from 'node:assert/strict';
import { codeText, forecastUrl, hoursFor, inForecast, summarize } from '../src/weather';

const u = new URL(forecastUrl(33.4484, -112.074, false));
assert.equal(u.host, 'api.open-meteo.com');
assert.equal(u.searchParams.get('latitude'), '33.448'); assert.equal(u.searchParams.get('temperature_unit'), 'fahrenheit'); assert.equal(u.searchParams.get('wind_speed_unit'), 'mph');
assert.equal(new URL(forecastUrl(51.5, 0, true)).searchParams.get('temperature_unit'), 'celsius');
const t0 = Date.parse('2027-01-05T15:00:00Z') / 1000;
const json = { hourly: {
  time: [0, 1, 2, 3, 4, 5].map((i) => t0 + i * 3600),
  temperature_2m: [60, 64, 68, 71, 70, 66], precipitation_probability: [0, 10, 20, 60, 40, 0], precipitation: [0, 0, 0, 0.1, 0, 0],
  wind_speed_10m: [5, 8, 12, 15, 10, 6], wind_gusts_10m: [8, 14, 22, 34, 18, 9], weather_code: [0, 1, 2, 95, 61, 3],
} };
const hrs = hoursFor(json, (t0 + 1800) * 1000, 150); // 15:30 for 2.5 h → the 15, 16, 17 hours
assert.deepEqual(hrs.map((h) => new Date(h.t).getUTCHours()), [15, 16, 17], 'the hours the activation covers');
const s = summarize(hoursFor(json, t0 * 1000, 300), false)!;
assert.equal(s.tempLo, 60); assert.equal(s.tempHi, 71); assert.equal(s.gustMax, 34); assert.equal(s.rainMax, 60);
assert.deepEqual(s.warnings.map((w) => w.kind), ['storm', 'gust', 'rain'], 'thunderstorms first, then gusts and rain');
assert.match(s.line, /^Thunderstorms, 60–71 °F, wind up to 15 mph \(gusts 34\), 60% chance of rain$/);
const calm = summarize(hoursFor(json, t0 * 1000, 60), false)!;
assert.equal(calm.warnings.length, 0); assert.match(calm.line, /^Clear, 60 °F, wind up to 5 mph$/);
assert.equal(codeText(45), 'Fog');
const now = Date.parse('2027-01-01T00:00:00Z');
assert.ok(inForecast(now + 3 * 86_400_000, now) && !inForecast(now + 20 * 86_400_000, now) && !inForecast(now - 2 * 3600_000, now), 'only within 16 days ahead');
assert.equal(summarize([], false), null);
console.log('PASS  activation weather: request, hours, summary, warnings');
