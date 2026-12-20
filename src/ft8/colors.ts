// Band activity highlighting, WSJT-X style: each decode gets the colours of the first category it matches.

export interface ColorRule { on: boolean; fg: string; bg: string }
export type ColorKey = 'tome' | 'newdxcc' | 'newdxccband' | 'newgrid' | 'newgridband' | 'activator' | 'newcall' | 'wkdband' | 'wkd' | 'cq' | 'ends';

/** In priority order: the first enabled category that matches a decode wins. */
export const COLOR_CATS: { key: ColorKey; label: string; hint: string }[] = [
  { key: 'tome', label: 'Calling me', hint: 'Messages addressed to your callsign' },
  { key: 'newdxcc', label: 'New DXCC', hint: 'A country you have never worked' },
  { key: 'newdxccband', label: 'New DXCC on this band', hint: 'Worked the country, but not on this band' },
  { key: 'newgrid', label: 'New grid', hint: 'A grid square you have never worked' },
  { key: 'newgridband', label: 'New grid on this band', hint: 'Worked the grid, but not on this band' },
  { key: 'activator', label: 'Activator (POTA, SOTA…)', hint: 'CQ POTA etc., or a station spotted as activating' },
  { key: 'newcall', label: 'New callsign', hint: 'A station you have never worked' },
  { key: 'wkdband', label: 'Worked before on this band', hint: 'In your log (or imported history) on this band' },
  { key: 'wkd', label: 'Worked on another band', hint: 'In your log, but not on this band' },
  { key: 'cq', label: 'CQ', hint: 'Any other CQ' },
  { key: 'ends', label: '73 / RR73', hint: 'Stations finishing a QSO (often free to call next)' },
];

export const DEFAULT_COLORS: Record<ColorKey, ColorRule> = {
  tome: { on: true, fg: '#ffb3b3', bg: '#4a1f24' },
  newdxcc: { on: true, fg: '#ff5d8f', bg: '#3a1424' },
  newdxccband: { on: true, fg: '#ff9ebd', bg: '' },
  newgrid: { on: true, fg: '#4cc9f0', bg: '#0f2c38' },
  newgridband: { on: true, fg: '#9adcf5', bg: '' },
  activator: { on: true, fg: '#3ddc97', bg: '#0f2a1e' },
  newcall: { on: false, fg: '#ffd166', bg: '' },
  wkdband: { on: true, fg: '#6b7785', bg: '' },
  wkd: { on: false, fg: '#a9b4c0', bg: '' },
  cq: { on: true, fg: '#3ddc97', bg: '' },
  ends: { on: false, fg: '#e9c46a', bg: '' },
};

export const colorsWithDefaults = (c?: Partial<Record<ColorKey, Partial<ColorRule>>>): Record<ColorKey, ColorRule> => {
  const out = {} as Record<ColorKey, ColorRule>;
  for (const k of Object.keys(DEFAULT_COLORS) as ColorKey[]) out[k] = { ...DEFAULT_COLORS[k], ...(c?.[k] ?? {}) };
  return out;
};

/** The flags a decode carries, from which its category is chosen. */
export interface RowFlags { tome: boolean; cq: boolean; ends: boolean; newdxcc: boolean; newdxccband: boolean; newgrid: boolean; newgridband: boolean; activator: boolean; newcall: boolean; wkdband: boolean; wkd: boolean }

export function categoryOf(f: RowFlags, c: Record<ColorKey, ColorRule>): ColorKey | null {
  for (const { key } of COLOR_CATS) if (c[key].on && f[key]) return key;
  return null;
}

/** CSS for the categories (a <style> element's text). */
export function colorCss(c: Record<ColorKey, ColorRule>): string {
  return (Object.keys(c) as ColorKey[]).map((k) =>
    `.f8row.c-${k} .msg{color:${c[k].fg}${k === 'tome' ? ';font-weight:600' : ''}}${c[k].bg ? `.f8row.c-${k}{background:${c[k].bg}}` : ''}`).join('\n');
}
