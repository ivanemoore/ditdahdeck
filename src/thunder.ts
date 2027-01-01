// Thunderstorm warning during an activation (Jan 2027). Lightning-strike networks don't let apps use their data
// (Blitzortung's is for its own map only; Vaisala and Earth Networks are paid), so this warns from sources that
// allow it:
//  - Open-Meteo's forecast for your grid (free for non-commercial apps, CC BY 4.0): a thunderstorm weather code now,
//    in the next 15-minute steps or in the next two hours.
//  - In the US, the National Weather Service's active alerts for the point (public domain): Severe Thunderstorm and
//    Tornado warnings and watches, Special Weather Statements about lightning.
// It says "thunderstorms forecast" or names the NWS alert; it never claims to have seen a strike. No DOM here.

export const THUNDER_CREDIT = 'Open-Meteo.com forecast; US alerts from the National Weather Service';
/** WMO codes 95, 96 and 99: thunderstorm (with hail for 96/99). */
export const isThunderCode = (c: number | undefined | null) => c === 95 || c === 96 || c === 99;

export function nowcastUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(3), longitude: lon.toFixed(3), current: 'weather_code',
    minutely_15: 'weather_code', hourly: 'weather_code', forecast_hours: '3', forecast_minutely_15: '8',
    timezone: 'UTC', timeformat: 'unixtime',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

export interface ThunderForecast { now: boolean; /** When thunder is first forecast in the next two hours (ms), or null. */ soon: number | null }
export function parseNowcast(json: unknown, now = Date.now()): ThunderForecast {
  const j = json as { current?: { weather_code?: number }; minutely_15?: { time?: number[]; weather_code?: number[] }; hourly?: { time?: number[]; weather_code?: number[] } };
  const cur = isThunderCode(j?.current?.weather_code);
  let soon: number | null = null;
  const scan = (t?: number[], c?: number[], step = 0) => {
    (t ?? []).forEach((s, i) => {
      const at = s * 1000;
      if (at + step < now || at > now + 2 * 3600_000) return;
      if (isThunderCode(c?.[i]) && (soon === null || at < soon)) soon = Math.max(at, now);
    });
  };
  scan(j?.minutely_15?.time, j?.minutely_15?.weather_code, 15 * 60_000);
  scan(j?.hourly?.time, j?.hourly?.weather_code, 3600_000);
  return { now: cur, soon: cur ? now : soon };
}

/** Roughly the US and its territories the NWS covers (it answers 404 elsewhere). */
export const inNwsArea = (lat: number, lon: number) => lat > 17 && lat < 72 && lon < -64 && lon > -180;
export const nwsAlertsUrl = (lat: number, lon: number) => `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;

export interface StormAlert { event: string; headline: string; ends: number | null }
/** The NWS alerts that mean thunder or worse. */
export function parseNwsAlerts(json: unknown): StormAlert[] {
  const feats = (json as { features?: { properties?: { event?: string; headline?: string; description?: string; ends?: string; expires?: string } }[] })?.features ?? [];
  const out: StormAlert[] = [];
  for (const f of feats) {
    const p = f.properties ?? {};
    const ev = p.event ?? '';
    const lightning = /Special Weather Statement/i.test(ev) && /lightning|thunderstorm/i.test(`${p.headline ?? ''} ${p.description ?? ''}`);
    if (!/thunderstorm|tornado/i.test(ev) && !lightning) continue;
    const e = Date.parse(p.ends ?? p.expires ?? '');
    out.push({ event: ev, headline: p.headline ?? ev, ends: Number.isFinite(e) ? e : null });
  }
  // Warnings before watches before statements.
  const rank = (a: StormAlert) => (/warning/i.test(a.event) ? 0 : /watch/i.test(a.event) ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** The line to show, or null when there's nothing to warn about. `key`: the same warning isn't shown twice. */
export function thunderMessage(f: ThunderForecast | null, alerts: StormAlert[], now = Date.now()): { text: string; key: string } | null {
  if (alerts.length) {
    const a = alerts[0];
    const until = a.ends ? ` until ${new Date(a.ends).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
    return { text: `⚡ ${a.event}${until} for your location (National Weather Service). Consider taking the antenna down and getting to shelter.`, key: `nws|${a.event}|${a.ends ?? ''}` };
  }
  if (f?.now) return { text: '⚡ Thunderstorms are forecast at your location now (Open-Meteo). Consider taking the antenna down and getting to shelter.', key: 'om|now' };
  if (f?.soon) {
    const mins = Math.max(0, Math.round((f.soon - now) / 60_000));
    return { text: `⚡ Thunderstorms are forecast at your location ${mins < 20 ? 'within 20 minutes' : `in about ${Math.round(mins / 15) * 15} minutes`} (Open-Meteo). Keep an eye on the sky.`, key: `om|soon|${Math.floor(f.soon / 3600_000)}` };
  }
  return null;
}
