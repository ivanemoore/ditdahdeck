// US amateur HF/6 m band edges and sensible starting frequencies.
export interface Band { name: string; lo: number; hi: number; bs: number; start: number; startMode: 'LSB' | 'USB' | 'CW' }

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
];

export const bandOf = (hz: number) => BANDS.find((b) => hz >= b.lo && hz <= b.hi) ?? null;

export const FT8_FREQS: Record<string, number> = {
  '160': 1_840_000, '80': 3_573_000, '60': 5_357_000, '40': 7_074_000, '30': 10_136_000, '20': 14_074_000,
  '17': 18_100_000, '15': 21_074_000, '12': 24_915_000, '10': 28_074_000, '6': 50_313_000,
};

export const FT4_FREQS: Record<string, number> = {
  '80': 3_575_000, '40': 7_047_500, '30': 10_140_000, '20': 14_080_000, '17': 18_104_000,
  '15': 21_140_000, '12': 24_919_000, '10': 28_180_000, '6': 50_318_000,
};
