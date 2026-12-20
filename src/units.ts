// Distances in the user's chosen unit (Settings → Display).
export type Units = 'mi' | 'km';
export const KM_PER_MI = 1.609344;
/** Miles → number in the chosen unit. */
export const toUnit = (miles: number, u: Units) => (u === 'km' ? miles * KM_PER_MI : miles);
/** "589 mi" / "948 km" */
export const fmtDist = (miles: number, u: Units) => `${Math.round(toUnit(miles, u)).toLocaleString()} ${u}`;
/** Metres for a ring of `n` in the chosen unit. */
export const unitMetres = (n: number, u: Units) => n * (u === 'km' ? 1000 : 1609.344);
