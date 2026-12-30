// Colour helpers.

/** WCAG relative luminance of a #rrggbb colour (0 = black, 1 = white). */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return 0;
  const lin = (c: string) => { const v = parseInt(c, 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
}
/** Black or white text, whichever has more contrast on `bg` (#rrggbb). */
export function inkFor(bg: string): string {
  const L = luminance(bg);
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0d1217' : '#ffffff';
}
