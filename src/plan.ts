// Activation planner logic: sun times at the park, the likely bands through the activation window, and a draft
// spot comment. The band outlook uses the current solar figures with day or night at the park at each time.
import { groupOf, sunElevation, type BandCond, type Cond } from './solar';

export interface SunTimes { rise: Date | null; set: Date | null; dawn: Date | null; dusk: Date | null; noon: Date }

/** Sunrise, sunset and civil twilight for the 24 hours from `dayStart` (pass local midnight). */
export function sunTimes(lat: number, lon: number, dayStart: Date): SunTimes {
  const step = 60_000;
  let rise: Date | null = null, set: Date | null = null, dawn: Date | null = null, dusk: Date | null = null;
  let noon = dayStart, hi = -91;
  let prev = sunElevation(lat, lon, dayStart);
  for (let t = dayStart.getTime() + step; t <= dayStart.getTime() + 86_400_000; t += step) {
    const d = new Date(t);
    const e = sunElevation(lat, lon, d);
    // Sunrise/sunset: the sun's top edge with refraction, about -0.83 degrees.
    if (prev < -0.833 && e >= -0.833 && !rise) rise = d;
    if (prev >= -0.833 && e < -0.833 && !set) set = d;
    if (prev < -6 && e >= -6 && !dawn) dawn = d;
    if (prev >= -6 && e < -6 && !dusk) dusk = d;
    if (e > hi) { hi = e; noon = d; }
    prev = e;
  }
  return { rise, set, dawn, dusk, noon };
}

export interface PlanSlot { t: Date; sunEl: number; light: 'day' | 'twilight' | 'night'; bands: { group: string; cond: Cond }[] }

/** Every `stepMin` through the window: day or night at the park and how each band group should be. */
export function bandOutlook(lat: number, lon: number, start: Date, minutes: number, bands: BandCond[], stepMin = 30): PlanSlot[] {
  const out: PlanSlot[] = [];
  for (let m = 0; m <= minutes; m += stepMin) {
    const t = new Date(start.getTime() + m * 60_000);
    const el = sunElevation(lat, lon, t);
    const light = el > 0 ? 'day' : el > -12 ? 'twilight' : 'night';
    // Twilight is when the greyline helps the low bands: count it as night for 80-40 m and day for the rest.
    out.push({ t, sunEl: el, light, bands: bands.map((b) => ({ group: b.band, cond: (light === 'day' || (light === 'twilight' && b.band !== '80m-40m') ? b.day : b.night) })) });
  }
  return out;
}

const PREFERRED = ['20', '40', '17', '15', '30', '10', '12', '80', '60'];
const RANK: Record<Cond, number> = { Good: 2, Fair: 1, Poor: 0 };
/** The best bands over the whole window, among the radio's bands (in metres, as the band list names them). */
export function bestBands(slots: PlanSlot[], radioBands: string[]): string[] {
  const score = new Map<string, number>();
  for (const b of radioBands) {
    const g = groupOf(b);
    if (!g) continue;
    const s = slots.reduce((a, sl) => a + RANK[sl.bands.find((x) => x.group === g)?.cond ?? 'Poor'], 0);
    score.set(b, s);
  }
  const max = Math.max(0, ...score.values());
  // Ties go to the bands most activators and hunters use.
  const pref = (b: string) => { const i = PREFERRED.indexOf(b); return i < 0 ? 99 : i; };
  return [...score].filter(([b, s]) => s > 0 && s >= max - slots.length * 0.5 && b !== '160').sort((a, b) => b[1] - a[1] || pref(a[0]) - pref(b[0])).map(([b]) => b);
}

/** A draft spot comment, short enough for the spotting sites. */
export function spotComment(o: { sig: string; ref: string; name?: string; modes: string[]; bands: string[]; qrp?: boolean }): string {
  const parts = [`${o.sig} ${o.ref}`];
  if (o.name) parts.push(o.name.slice(0, 28));
  if (o.qrp) parts.push('QRP');
  if (o.modes.length) parts.push(o.modes.join('/'));
  if (o.bands.length) parts.push(o.bands.slice(0, 4).map((b) => `${b}m`).join(' '));
  return parts.join(' · ').slice(0, 120);
}

export interface SavedPlan { id: string; sig: string; ref: string; name: string; lat: number; lon: number; grid: string; start: string; minutes: number; modes: string[]; comment: string; qrp?: boolean }
const KEY = 'rigdeck.plans.v1';
export function loadPlans(): SavedPlan[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }
export function savePlans(p: SavedPlan[]) { try { localStorage.setItem(KEY, JSON.stringify(p.slice(-40))); } catch { /* full */ } }
