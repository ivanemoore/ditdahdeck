// The frequency scale above a waterfall: drawn at the screen's real pixel density so the numbers are sharp, with
// minor and major ticks and labels spaced so they never crowd (like an SDR's scale).

export interface ScaleOpts {
  /** Audio range shown, Hz (minHz to maxHz). */
  maxHz: number;
  /** Left edge (Hz), when zoomed in or centred; default 0. Can be below 0 (nothing there, drawn dark). */
  minHz?: number;
  /** Turn an audio frequency into the label's frequency (e.g. the RF frequency in Hz); null = show audio Hz. */
  toRf?: ((audioHz: number) => number) | null;
  /** CSS height (px). */
  height?: number;
}

/** Size the canvas for its CSS box at the device pixel ratio; returns the ratio. */
export function fitScale(c: HTMLCanvasElement, cssHeight = 22): number {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(100, Math.round(c.clientWidth * dpr)), h = Math.round(cssHeight * dpr);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return dpr;
}

/** Draw the background, ticks and labels. Returns a function from audio Hz to canvas x, for markers drawn after. */
export function drawScaleBase(c: HTMLCanvasElement, o: ScaleOpts): { px: (hz: number) => number; dpr: number; g: CanvasRenderingContext2D } | null {
  const g = c.getContext('2d');
  if (!g) return null;
  const dpr = fitScale(c, o.height ?? 22);
  const w = c.width, h = c.height;
  const min = o.minHz ?? 0, range = Math.max(1, o.maxHz - min);
  const px = (hz: number) => ((hz - min) / range) * w;
  // Background: a slight top-to-bottom shade, with a line along the bottom.
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#26313b'); grad.addColorStop(1, '#141b22');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = '#3a4754'; g.fillRect(0, h - 1, w, 1);
  // Label spacing: the smallest step whose labels are at least ~64 CSS px apart.
  const rf = o.toRf ?? null;
  const pxPerHz = w / range / dpr;
  const steps = [50, 100, 200, 250, 500, 1000, 2000];
  const major = steps.find((s) => s * pxPerHz >= (rf ? 64 : 44)) ?? 2000;
  const minor = major >= 500 ? major / 5 : major / 4;
  // When the labels are RF, tick on round RF frequencies, not round audio ones.
  const rfAt = (hz: number) => (rf ? rf(hz) : hz);
  const lo = rfAt(min), hi = rfAt(o.maxHz);
  const rfLo = Math.min(lo, hi), rfHi = Math.max(lo, hi);
  const toX = (f: number) => (rf ? px(min + ((f - lo) / (hi - lo)) * range) : px(f));
  const first = (step: number) => Math.ceil((rf ? rfLo : Math.max(0, rfLo)) / step) * step; // no negative audio labels
  g.fillStyle = '#7f8e9c';
  for (let f = first(minor); f <= rfHi; f += minor) g.fillRect(Math.round(toX(f)), h - Math.round(4 * dpr), Math.max(1, Math.round(dpr)), Math.round(4 * dpr));
  g.font = `600 ${Math.round(11 * dpr)}px ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, monospace`;
  g.textAlign = 'center'; g.textBaseline = 'top';
  let lastRight = -Infinity;
  for (let f = first(major); f <= rfHi; f += major) {
    const x = Math.round(toX(f));
    g.fillStyle = '#c9d4de';
    g.fillRect(x, h - Math.round(8 * dpr), Math.max(1, Math.round(dpr)), Math.round(8 * dpr));
    // RF labels in kHz (14030.5); audio in Hz (1500).
    const label = rf ? (f / 1000).toFixed(major % 1000 ? (major % 100 ? 2 : 1) : 0) : String(f);
    const tw = g.measureText(label).width;
    const tx = Math.min(w - tw / 2 - 2, Math.max(tw / 2 + 2, x));
    // A label kept on screen at an edge can run into its neighbour: leave that one out (its tick stays).
    if (tx - tw / 2 < lastRight + 6 * dpr) continue;
    lastRight = tx + tw / 2;
    g.fillStyle = '#e6edf3';
    g.fillText(label, tx, Math.round(2 * dpr));
  }
  g.textAlign = 'start'; g.textBaseline = 'alphabetic';
  return { px, dpr, g };
}
