// Q65's periods and tone spacings: the small part the screens need, without the codec (q65.ts loads that only when
// Q65 is used, so the app starts faster).
export const Q65_RATE = 12000;
export const Q65_NSPS: Record<number, number> = { 15: 1800, 30: 3600, 60: 7200, 120: 16000, 300: 41472 };
export type Q65Period = 15 | 30 | 60 | 120 | 300;
/** "30A" → period 30, submode 0. */
export function parseQ65(name: string): { period: Q65Period; sub: number } | null {
  const m = /^(15|30|60|120|300)([A-E])$/i.exec(name.trim());
  return m ? { period: Number(m[1]) as Q65Period, sub: m[2].toUpperCase().charCodeAt(0) - 65 } : null;
}
/** Where a transmission starts in its period (WSJT-X: 1 s for the 60 s and longer ones, else 0.5 s). */
export const q65StartS = (period: Q65Period) => (Q65_NSPS[period] >= 7200 ? 1.0 : 0.5);
