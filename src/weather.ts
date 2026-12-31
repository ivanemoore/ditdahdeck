// The weather for a planned activation: hourly forecast from Open-Meteo (free for non-commercial apps, no key; data
// CC BY 4.0, credited where it's shown), summed up for the activation's hours with warnings that matter outdoors with
// a mast: thunderstorms, strong gusts, rain, heat and cold. Forecasts go 16 days ahead.

export const WEATHER_CREDIT = { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' };
export const FORECAST_DAYS = 16;

export interface WxHour { t: number; temp: number; rain: number; precip: number; wind: number; gust: number; code: number }
export interface WxSummary {
  hours: WxHour[];
  tempLo: number; tempHi: number; windMax: number; gustMax: number; rainMax: number;
  /** Plain-language warnings, most serious first. */
  warnings: { kind: 'storm' | 'gust' | 'rain' | 'heat' | 'cold'; text: string }[];
  /** A one-line description ("Mostly clear, 62–70 °F, wind up to 12 mph"). */
  line: string;
}

/** The forecast request for a place (metric: °C and km/h; otherwise °F and mph). */
export function forecastUrl(lat: number, lon: number, metric: boolean): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(3), longitude: lon.toFixed(3),
    hourly: 'temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code',
    timezone: 'UTC', timeformat: 'unixtime', forecast_days: String(FORECAST_DAYS),
    temperature_unit: metric ? 'celsius' : 'fahrenheit', wind_speed_unit: metric ? 'kmh' : 'mph', precipitation_unit: metric ? 'mm' : 'inch',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

/** WMO weather codes in words. */
export function codeText(c: number): string {
  if (c === 0) return 'Clear';
  if (c <= 2) return 'Partly cloudy';
  if (c === 3) return 'Cloudy';
  if (c === 45 || c === 48) return 'Fog';
  if (c >= 51 && c <= 57) return 'Drizzle';
  if (c >= 61 && c <= 67) return 'Rain';
  if (c >= 71 && c <= 77) return 'Snow';
  if (c >= 80 && c <= 82) return 'Showers';
  if (c === 85 || c === 86) return 'Snow showers';
  if (c >= 95) return 'Thunderstorms';
  return 'Mixed';
}
const worst = (codes: number[]) => [...codes].sort((a, b) => b - a)[0] ?? 0;

/** The forecast's hours from `start` for `minutes` (the hour it starts in, through the hour it ends in). */
export function hoursFor(json: unknown, start: number, minutes: number): WxHour[] {
  const h = (json as { hourly?: Record<string, number[]> })?.hourly;
  if (!h?.time?.length) return [];
  const end = start + minutes * 60_000;
  const out: WxHour[] = [];
  h.time.forEach((s, i) => {
    const t = s * 1000;
    if (t + 3600_000 <= start || t >= end) return;
    out.push({ t, temp: h.temperature_2m?.[i] ?? NaN, rain: h.precipitation_probability?.[i] ?? 0, precip: h.precipitation?.[i] ?? 0, wind: h.wind_speed_10m?.[i] ?? 0, gust: h.wind_gusts_10m?.[i] ?? 0, code: h.weather_code?.[i] ?? 0 });
  });
  return out;
}

/** The activation's weather in a line, with warnings. */
export function summarize(hours: WxHour[], metric: boolean): WxSummary | null {
  if (!hours.length) return null;
  const T = metric ? '°C' : '°F', W = metric ? 'km/h' : 'mph';
  const temps = hours.map((x) => x.temp).filter(Number.isFinite);
  const tempLo = Math.round(Math.min(...temps)), tempHi = Math.round(Math.max(...temps));
  const windMax = Math.round(Math.max(...hours.map((x) => x.wind))), gustMax = Math.round(Math.max(...hours.map((x) => x.gust)));
  const rainMax = Math.round(Math.max(...hours.map((x) => x.rain)));
  const warnings: WxSummary['warnings'] = [];
  const storms = hours.filter((x) => x.code >= 95);
  if (storms.length) warnings.push({ kind: 'storm', text: `Thunderstorms forecast around ${new Date(storms[0].t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: take the antenna down and get off high ground` });
  const gustLim = metric ? 50 : 30;
  if (gustMax >= gustLim) warnings.push({ kind: 'gust', text: `Gusts to ${gustMax} ${W}: guy the mast well, or keep it short` });
  if (rainMax >= 50) warnings.push({ kind: 'rain', text: `${rainMax}% chance of rain: bring cover for the radio` });
  if (tempHi >= (metric ? 35 : 95)) warnings.push({ kind: 'heat', text: `Up to ${tempHi} ${T}: shade, water, and keep the radio and battery out of the sun` });
  if (tempLo <= (metric ? 0 : 32)) warnings.push({ kind: 'cold', text: `Down to ${tempLo} ${T}: batteries run down faster in the cold` });
  const line = `${codeText(worst(hours.map((x) => x.code)))}, ${tempLo === tempHi ? `${tempLo}` : `${tempLo}–${tempHi}`} ${T}, wind up to ${windMax} ${W}${gustMax > windMax + 5 ? ` (gusts ${gustMax})` : ''}${rainMax >= 20 ? `, ${rainMax}% chance of rain` : ''}`;
  return { hours, tempLo, tempHi, windMax, gustMax, rainMax, warnings, line };
}

/** Is a date within the forecast's reach? (days ahead, from now) */
export const inForecast = (start: number, now = Date.now()) => start + 3600_000 > now && start < now + (FORECAST_DAYS - 0.5) * 86_400_000;
