// Amateur band edges and sensible starting frequencies, as in the US (IARU Region 2); region.ts changes these tables in
// place for Region 1 or 3. A band's name plus "m" is its ADIF band (40m, 2m, 70cm:
// the 70 cm band is named '70c' for that reason).
export interface Band { name: string; lo: number; hi: number; bs: number; start: number; startMode: 'LSB' | 'USB' | 'CW' | 'FM' }

export const BANDS: Band[] = [
  { name: '160', lo: 1_800_000, hi: 2_000_000, bs: 0, start: 1_840_000, startMode: 'LSB' },
  { name: '80', lo: 3_500_000, hi: 4_000_000, bs: 1, start: 3_850_000, startMode: 'LSB' },
  { name: '60', lo: 5_330_500, hi: 5_406_500, bs: 2, start: 5_357_000, startMode: 'USB' },
  { name: '40', lo: 7_000_000, hi: 7_300_000, bs: 3, start: 7_200_000, startMode: 'LSB' },
  { name: '30', lo: 10_100_000, hi: 10_150_000, bs: 4, start: 10_110_000, startMode: 'CW' },
  { name: '20', lo: 14_000_000, hi: 14_350_000, bs: 5, start: 14_285_000, startMode: 'USB' },
  { name: '17', lo: 18_068_000, hi: 18_168_000, bs: 6, start: 18_140_000, startMode: 'USB' },
  { name: '15', lo: 21_000_000, hi: 21_450_000, bs: 7, start: 21_300_000, startMode: 'USB' },
  { name: '12', lo: 24_890_000, hi: 24_990_000, bs: 8, start: 24_950_000, startMode: 'USB' },
  { name: '10', lo: 28_000_000, hi: 29_700_000, bs: 9, start: 28_400_000, startMode: 'USB' },
  { name: '6', lo: 50_000_000, hi: 54_000_000, bs: 10, start: 50_125_000, startMode: 'USB' },
  // VHF/UHF (FM calling frequencies to start): for radios without CAT, such as handhelds.
  { name: '2', lo: 144_000_000, hi: 148_000_000, bs: -1, start: 146_520_000, startMode: 'FM' },
  { name: '1.25', lo: 222_000_000, hi: 225_000_000, bs: -1, start: 223_500_000, startMode: 'FM' },
  { name: '70c', lo: 420_000_000, hi: 450_000_000, bs: -1, start: 446_000_000, startMode: 'FM' },
];

/**
 * Where CW is on each band (US band plan CW / data segment, kept below the digital frequencies) and a usual
 * place to start. 60 m is channelized: its CW channel centre.
 */
export const CW_SEGMENTS: Record<string, { lo: number; hi: number; start: number }> = {
  '160': { lo: 1_800_000, hi: 1_840_000, start: 1_820_000 },
  '80': { lo: 3_500_000, hi: 3_570_000, start: 3_530_000 },
  '60': { lo: 5_330_500, hi: 5_406_500, start: 5_358_500 },
  '40': { lo: 7_000_000, hi: 7_070_000, start: 7_030_000 },
  '30': { lo: 10_100_000, hi: 10_130_000, start: 10_110_000 },
  '20': { lo: 14_000_000, hi: 14_070_000, start: 14_030_000 },
  '17': { lo: 18_068_000, hi: 18_095_000, start: 18_080_000 },
  '15': { lo: 21_000_000, hi: 21_070_000, start: 21_030_000 },
  '12': { lo: 24_890_000, hi: 24_910_000, start: 24_900_000 },
  '10': { lo: 28_000_000, hi: 28_070_000, start: 28_030_000 },
  '6': { lo: 50_000_000, hi: 50_100_000, start: 50_090_000 },
};
/** The phone (SSB) part of each band, for leaving the digital frequencies. 30 m has no phone. */
export const inPhoneSegment = (hz: number): boolean => {
  const b = bandOf(hz);
  if (!b || b.startMode === 'CW') return false;
  if (b.startMode === 'FM') return true;
  return b.name === '60' ? true : hz >= (PHONE_LO[b.name] ?? b.lo);
};
/** Where the phone (SSB) part of each band starts (US band plan; region.ts changes it for Regions 1 and 3). */
export const PHONE_LO: Record<string, number> = { '160': 1_843_000, '80': 3_600_000, '60': 0, '40': 7_125_000, '20': 14_150_000, '17': 18_110_000, '15': 21_200_000, '12': 24_930_000, '10': 28_300_000, '6': 50_100_000 };

export const bandOf = (hz: number) => BANDS.find((b) => hz >= b.lo && hz <= b.hi) ?? null;

export const FT8_FREQS: Record<string, number> = {
  '160': 1_840_000, '80': 3_573_000, '60': 5_357_000, '40': 7_074_000, '30': 10_136_000, '20': 14_074_000,
  '17': 18_100_000, '15': 21_074_000, '12': 24_915_000, '10': 28_074_000, '6': 50_313_000,
  // 2 m and 70 cm: WSJT-X's defaults (and where the UV-K5's CEC firmware is calibrated to transmit).
  '2': 144_174_000, '70c': 432_065_000,
};

/**
 * Usual dial frequencies (USB / DATA-U) for the Digital screen's other modes, and where the signals sit in the
 * audio passband at that dial. These are customs, not channels: listen first. Sources: Olivia from the
 * Olivia calling-frequency list, Feld Hell from the Feld Hell Club, JS8 from JS8Call's defaults, PSK31 and RTTY from the usual US band plan
 * centres of activity.
 */
export const OTHER_FREQS: Record<string, { audioHz: number; dials: Record<string, number> }> = {
  PSK: { audioHz: 1000, dials: { '160': 1_838_000, '80': 3_580_000, '40': 7_070_000, '30': 10_142_000, '20': 14_070_000, '17': 18_100_000, '15': 21_070_000, '12': 24_920_000, '10': 28_120_000 } },
  RTTY: { audioHz: 1500, dials: { '80': 3_585_000, '40': 7_080_000, '20': 14_080_000, '17': 18_100_000, '15': 21_080_000, '12': 24_920_000, '10': 28_080_000 } },
  OLIVIA: { audioHz: 1500, dials: { '160': 1_837_500, '80': 3_581_500, '40': 7_071_500, '30': 10_141_500, '20': 14_071_500, '17': 18_097_500, '15': 21_071_500, '12': 24_921_500, '10': 28_121_500 } },
  // JS8Call's default dial frequencies.
  JS8: { audioHz: 1000, dials: { '160': 1_842_000, '80': 3_578_000, '40': 7_078_000, '30': 10_130_000, '20': 14_078_000, '17': 18_104_000, '15': 21_078_000, '12': 24_922_000, '10': 28_078_000, '6': 50_318_000 } },
  // MFSK and THOR: no agreed calling frequencies (nets pick their own), so tune by hand.
  MFSK: { audioHz: 1500, dials: {} },
  // SSTV calling frequencies (phone, LSB on 80 and 40 m); the picture spans 1100–2300 Hz of audio, so no tuning by click.
  SSTV: { audioHz: 1700, dials: { '80': 3_845_000, '40': 7_171_000, '20': 14_230_000, '15': 21_340_000, '10': 28_680_000 } },
  HELL: { audioHz: 1000, dials: { '160': 1_842_500, '80': 3_579_000, '40': 7_079_000, '30': 10_137_000, '20': 14_062_000, '17': 18_099_000, '15': 21_062_000, '12': 24_923_000, '10': 28_062_000 } },
};
/** The table for a Digital-screen mode name (PSK31/63/125 share PSK's). WSPR's is in digi/wspr.ts. */
export const otherFreqs = (mode: string) => OTHER_FREQS[mode.startsWith('PSK') ? 'PSK' : mode];

/** MSK144 (meteor scatter): WSJT-X's frequency list (Region 2; region.ts switches 6 m and 2 m for Region 1). */
export const MSK144_FREQS: Record<string, number> = { '6': 50_260_000, '2': 144_150_000, '70c': 432_360_000 };
/** Q65: WSJT-X's frequency list (the ones it marks as the usual ones; 432.065 is EME). */
export const Q65_FREQS: Record<string, number> = { '6': 50_275_000, '2': 144_180_000, '1.25': 222_065_000, '70c': 432_065_000 };
export const FT4_FREQS: Record<string, number> = {
  '80': 3_575_000, '40': 7_047_500, '30': 10_140_000, '20': 14_080_000, '17': 18_104_000,
  '15': 21_140_000, '12': 24_919_000, '10': 28_180_000, '6': 50_318_000,
};
