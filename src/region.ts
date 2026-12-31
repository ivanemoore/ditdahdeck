// IARU regions: the band edges, CW and phone segments and the usual digital frequencies differ a little between
// Region 1 (Europe, Africa, the Middle East, Russia and central Asia), Region 2 (the Americas) and Region 3 (the rest of
// Asia and the Pacific). The tables in bands.ts and digi/wspr.ts are Region 2's (DitDahDeck started in the US); this
// changes them in place for the user's region, so everything that reads them follows.
// Sources: WSJT-X's default frequency list (FT8, FT4, WSPR are the same worldwide except FT4 on 80 m in Region 3);
// the IARU Region 1 band plan and its calling frequencies for PSK, RTTY, Olivia and Hell; JS8Call's defaults (the same
// worldwide); the WRC-15 60 m band (5351.5–5366.5 kHz), which the US also has since February 2026.
import { BANDS, CW_SEGMENTS, FT4_FREQS, MSK144_FREQS, FT8_FREQS, OTHER_FREQS, PHONE_LO, type Band } from './bands';
import { gridToLatLon } from './geo';
import { WSPR_DIALS } from './digi/wspr';

export type Region = 1 | 2 | 3;

/**
 * The IARU region for a grid locator, from where it is (good enough to pick band plans; the borders are rough in
 * the Middle East and central Asia, so Settings can override it). null for no or a bad grid.
 */
export function regionOfGrid(grid: string): Region | null {
  const ll = gridToLatLon(grid ?? '');
  if (!ll) return null;
  const [lat, lon] = ll;
  if (lon >= -170 && lon <= -25) return 2;            // the Americas, Greenland, Hawaii
  if (lon < -170 || lon > 170) return lat > 60 ? 1 : 3; // Chukotka is Region 1; the Pacific islands Region 3
  if (lat >= 50) return 1;                             // Europe's north, Russia
  if (lon <= 45) return 1;                             // Europe, Africa, Turkey, the Levant, Iraq, western Arabia
  if (lon <= 60 && lat < 27) return 1;                 // the Gulf states, Oman, Yemen (Iran is north of them)
  if (lon <= 48 && lat < 30) return 1;                 // Kuwait
  if (lat >= 40 && lon <= 87) return 1;                // the Caucasus, Kazakhstan, central Asia
  if (lat >= 42 && lon >= 87 && lon <= 120 && lat < 50 && !(lon > 111 && lat < 45)) return 1; // Mongolia (roughly)
  return 3;                                            // Iran east to Japan, India, China, south-east Asia, Oceania
}

/** The region to use: the one chosen in Settings, else from the grid, else Region 2. */
export function regionFor(s: { region?: number; myGrid?: string }): Region {
  return s.region === 1 || s.region === 2 || s.region === 3 ? s.region : regionOfGrid(s.myGrid ?? '') ?? 2;
}

type BandPatch = Partial<Pick<Band, 'lo' | 'hi' | 'start' | 'startMode'>>;
// A band's lo/hi here are the region's allocation (where you may transmit). BANDS keeps the widest edges (Region 2's,
// which take in the others), so a spot from another region (a US station on 7.250 heard in Europe) still has a band;
// only the starting frequency changes. Use allocation() for "may I transmit here".
interface RegionPlan {
  bands: Record<string, BandPatch | null>; // null = no such band in this region (not an amateur band there)
  cw: Record<string, { lo: number; hi: number; start: number }>;
  phoneLo: Record<string, number>;
  ft4: Record<string, number>;
  other: Record<string, Record<string, number>>; // mode → band → dial
}
// Region 1 and 3 use the narrow-band digital segment at the bottom of 40 m (7.040–7.050 in Region 1), not 7.070–7.080,
// which is phone outside Region 2.
const DIGI_40_LOW = { PSK: { '40': 7_040_000, '80': 3_580_000 }, RTTY: { '40': 7_043_000, '80': 3_590_000 }, OLIVIA: { '40': 7_038_500 }, HELL: { '160': 1_840_000, '40': 7_043_000, '80': 3_583_000 } };
const PLANS: Record<Region, RegionPlan> = {
  2: { bands: {}, cw: {}, phoneLo: {}, ft4: {}, other: {} },
  1: {
    bands: {
      '160': { lo: 1_810_000, start: 1_900_000 }, '80': { hi: 3_800_000, start: 3_700_000 }, '60': { lo: 5_351_500, hi: 5_366_500, start: 5_360_000 },
      '40': { hi: 7_200_000, start: 7_150_000 }, '6': { hi: 52_000_000 }, '2': { hi: 146_000_000, start: 145_500_000 },
      '1.25': null, '70c': { lo: 430_000_000, hi: 440_000_000, start: 433_500_000 },
    },
    cw: { '160': { lo: 1_810_000, hi: 1_838_000, start: 1_830_000 }, '40': { lo: 7_000_000, hi: 7_040_000, start: 7_025_000 }, '60': { lo: 5_351_500, hi: 5_354_000, start: 5_352_000 } },
    phoneLo: { '160': 1_843_000, '80': 3_600_000, '40': 7_053_000, '20': 14_101_000, '17': 18_111_000, '15': 21_151_000, '12': 24_931_000, '10': 28_320_000, '6': 50_100_000 },
    ft4: {},
    // SSTV: Region 1's usual 80 m and 40 m spots (80 m stops at 3.8 MHz there).
    other: { ...DIGI_40_LOW, SSTV: { '80': 3_735_000, '40': 7_165_000 } },
  },
  3: {
    bands: {
      '80': { hi: 3_900_000, start: 3_750_000 }, '60': { lo: 5_351_500, hi: 5_366_500, start: 5_360_000 }, '40': { hi: 7_200_000, start: 7_150_000 },
      '2': { start: 145_000_000 }, '1.25': null, '70c': { lo: 430_000_000, hi: 440_000_000, start: 433_000_000 },
    },
    cw: { '40': { lo: 7_000_000, hi: 7_030_000, start: 7_025_000 }, '60': { lo: 5_351_500, hi: 5_354_000, start: 5_352_000 } },
    phoneLo: { '40': 7_060_000 },
    ft4: { '80': 3_568_000 },
    other: DIGI_40_LOW,
  },
};

// Region 2's tables as shipped, to go back to.
const BASE = {
  bands: BANDS.map((b) => ({ ...b })),
  cw: structuredClone(CW_SEGMENTS), phoneLo: { ...PHONE_LO }, ft4: { ...FT4_FREQS }, ft8: { ...FT8_FREQS }, msk: { ...MSK144_FREQS }, wspr: { ...WSPR_DIALS },
  other: Object.fromEntries(Object.entries(OTHER_FREQS).map(([k, v]) => [k, { ...v.dials }])),
};
let current: Region = 2;
export const currentRegion = () => current;

/** Switch the band tables to a region (in place). */
export function applyRegion(r: Region) {
  current = r;
  const p = PLANS[r];
  BANDS.forEach((b, i) => {
    const base = BASE.bands[i], patch = p.bands[b.name];
    b.start = patch?.start ?? base.start; b.startMode = patch?.startMode ?? base.startMode;
  });
  const reset = <T extends object>(t: T, base: T, over: Partial<T>) => {
    for (const k of Object.keys(t)) delete (t as Record<string, unknown>)[k];
    Object.assign(t, structuredClone(base), over);
  };
  reset(CW_SEGMENTS, BASE.cw, p.cw);
  reset(PHONE_LO, BASE.phoneLo, p.phoneLo);
  reset(FT4_FREQS, BASE.ft4, p.ft4);
  reset(FT8_FREQS, BASE.ft8, {});
  reset(MSK144_FREQS, BASE.msk, r === 1 ? { '6': 50_380_000, '2': 144_360_000 } : {}); // WSJT-X's Region 1 MSK144 frequencies
  reset(WSPR_DIALS, BASE.wspr, {});
  for (const [mode, t] of Object.entries(OTHER_FREQS)) t.dials = { ...BASE.other[mode], ...(p.other[mode] ?? {}) };
}

/** The band's allocation in the user's region (where you may transmit); null where it isn't an amateur band. */
export function allocation(band: string): { lo: number; hi: number } | null {
  const base = BASE.bands.find((b) => b.name === band);
  const patch = PLANS[current].bands[band];
  if (!base || patch === null) return null;
  return { lo: patch?.lo ?? base.lo, hi: patch?.hi ?? base.hi };
}

/** The bands you can use in your region, for band pickers that tune the radio (spots and logs keep every band). */
export const myBands = () => BANDS.filter((b) => allocation(b.name) !== null);
