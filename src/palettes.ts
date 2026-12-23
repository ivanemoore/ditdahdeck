// Waterfall colour schemes (256-entry RGB tables).
export type PaletteId = 'classic' | 'wsjtx' | 'icom' | 'yaesu' | 'flex' | 'turbo' | 'fire' | 'green' | 'gray' | 'viridis' | 'ice';
type Stop = [number, number, number, number];
const STOPS: Record<PaletteId, Stop[]> = {
  classic: [[0, 8, 12, 30], [0.35, 20, 60, 140], [0.6, 40, 190, 200], [0.8, 240, 220, 80], [1, 255, 80, 40]],
  wsjtx: [[0, 0, 0, 40], [0.3, 0, 0, 200], [0.5, 0, 200, 255], [0.7, 255, 255, 0], [0.85, 255, 140, 0], [1, 255, 0, 0]],
  // Look-alikes of the radios' and programs' screens (close, not exact).
  icom: [[0, 0, 0, 24], [0.3, 0, 24, 120], [0.5, 0, 120, 230], [0.65, 0, 230, 230], [0.8, 250, 240, 40], [0.92, 255, 70, 20], [1, 255, 255, 255]],
  yaesu: [[0, 4, 10, 52], [0.35, 10, 50, 150], [0.55, 40, 140, 230], [0.75, 120, 230, 255], [0.9, 255, 255, 140], [1, 255, 255, 255]],
  flex: [[0, 0, 0, 0], [0.3, 10, 20, 80], [0.5, 0, 90, 170], [0.65, 0, 190, 150], [0.8, 200, 230, 0], [0.92, 255, 120, 0], [1, 255, 0, 0]],
  turbo: [[0, 48, 18, 59], [0.15, 70, 104, 224], [0.3, 40, 180, 250], [0.45, 30, 240, 170], [0.6, 160, 252, 60], [0.75, 250, 190, 40], [0.9, 230, 80, 10], [1, 122, 4, 3]],
  fire: [[0, 0, 0, 0], [0.35, 120, 0, 0], [0.6, 230, 70, 0], [0.8, 255, 190, 40], [1, 255, 255, 220]],
  green: [[0, 0, 8, 0], [0.4, 0, 70, 10], [0.7, 30, 200, 60], [1, 200, 255, 200]],
  gray: [[0, 0, 0, 0], [1, 255, 255, 255]],
  viridis: [[0, 68, 1, 84], [0.25, 59, 82, 139], [0.5, 33, 145, 140], [0.75, 94, 201, 98], [1, 253, 231, 37]],
  ice: [[0, 2, 6, 20], [0.4, 30, 70, 130], [0.75, 140, 200, 240], [1, 255, 255, 255]],
};
export const PALETTES: { id: PaletteId; label: string }[] = [
  { id: 'classic', label: 'DitDahDeck blue' }, { id: 'wsjtx', label: 'WSJT-X style' }, { id: 'icom', label: 'Icom-style' }, { id: 'yaesu', label: 'Yaesu-style' },
  { id: 'flex', label: 'SmartSDR-style' }, { id: 'turbo', label: 'Turbo (SDR++ style)' }, { id: 'fire', label: 'Fire' },
  { id: 'green', label: 'Green phosphor' }, { id: 'gray', label: 'Grayscale' }, { id: 'viridis', label: 'Viridis' }, { id: 'ice', label: 'Ice' },
];
const cache = new Map<string, [number, number, number][]>();
export function palette(id: string): [number, number, number][] {
  const key = id in STOPS ? id : 'classic';
  const hit = cache.get(key);
  if (hit) return hit;
  const stops = STOPS[key as PaletteId];
  const p: [number, number, number][] = [];
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const k = Math.max(1, stops.findIndex((s) => s[0] >= x));
    const a = stops[k - 1], b = stops[k] ?? a;
    const f = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
    p.push([Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f), Math.round(a[3] + (b[3] - a[3]) * f)]);
  }
  cache.set(key, p);
  return p;
}
/** Map a level in dB above the noise floor to 0..255, with brightness (dB shift) and contrast (dB range). */
export const level = (dbAboveFloor: number, brightness: number, contrast: number) =>
  Math.max(0, Math.min(255, Math.round(((dbAboveFloor + brightness) / Math.max(6, contrast)) * 255)));
