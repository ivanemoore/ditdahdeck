// Finding a clear spot to transmit: where in the audio passband nobody else is. Built from the signals decoded in
// the last few slots (FT8/FT4) and, for any mode, from the waterfall's average energy.

export interface Lane { lo: number; hi: number }

export interface LaneOpts {
  /** Width of our own signal (FT8 50 Hz, FT4 83 Hz, PSK31 ~60 Hz, RTTY 170 Hz shift + ~100…). */
  width: number;
  /** Space to leave either side of other signals. */
  guard?: number;
  /** Usable passband. */
  min?: number; max?: number;
  /** Bin size (Hz). */
  step?: number;
}

/**
 * Busy-ness per bin (0 = clear). `signals` are other stations' lower edges and widths; `energy` is an optional
 * waterfall average (linear power per bin from 0 Hz, `energyBinHz` wide) where bins well above the median count as busy.
 */
export function occupancy(signals: { hz: number; width: number }[], o: LaneOpts, energy?: Float32Array, energyBinHz = 0): Uint8Array {
  const step = o.step ?? 10, min = o.min ?? 200, max = o.max ?? 2900, guard = o.guard ?? 15;
  const n = Math.ceil((max - min) / step);
  const busy = new Uint8Array(n);
  const mark = (lo: number, hi: number) => {
    for (let i = Math.max(0, Math.floor((lo - min) / step)); i < Math.min(n, Math.ceil((hi - min) / step)); i++) busy[i] = 1;
  };
  for (const s of signals) mark(s.hz - guard, s.hz + s.width + guard);
  if (energy && energyBinHz > 0) {
    const lo = Math.floor(min / energyBinHz), hi = Math.min(energy.length, Math.ceil(max / energyBinHz));
    const sorted = Array.from(energy.subarray(lo, hi)).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 0;
    for (let b = lo; b < hi; b++) if (energy[b] > median * 4) mark(b * energyBinHz - guard, (b + 1) * energyBinHz + guard);
  }
  return busy;
}

/** Clear stretches wide enough for our signal. */
export function freeLanes(busy: Uint8Array, o: LaneOpts): Lane[] {
  const step = o.step ?? 10, min = o.min ?? 200;
  const out: Lane[] = [];
  let start = -1;
  for (let i = 0; i <= busy.length; i++) {
    if (i < busy.length && !busy[i]) { if (start < 0) start = i; continue; }
    if (start >= 0) {
      const lo = min + start * step, hi = min + i * step;
      if (hi - lo >= o.width) out.push({ lo, hi });
      start = -1;
    }
  }
  return out;
}

/**
 * The best place for our signal's lower edge: the middle of the widest clear lane, preferring the middle of the
 * passband (filters roll off at the edges) and, between similar lanes, the one nearest where we are now.
 */
export function bestSpot(lanes: Lane[], o: LaneOpts, nowHz: number): { hz: number; lane: Lane } | null {
  if (!lanes.length) return null;
  const mid = ((o.min ?? 200) + (o.max ?? 2900)) / 2;
  let best: { hz: number; lane: Lane; score: number } | null = null;
  for (const l of lanes) {
    const hz = Math.round((l.lo + l.hi - o.width) / 2 / 10) * 10;
    const room = l.hi - l.lo - o.width;
    const score = Math.min(room, 400) - Math.abs(hz - mid) * 0.08 - Math.abs(hz - nowHz) * 0.05;
    if (!best || score > best.score) best = { hz, lane: l, score };
  }
  return best && { hz: best.hz, lane: best.lane };
}

/**
 * Automatic Find spot: stay put while the current offset still sits in an open lane; otherwise the best spot.
 * `floor` keeps it above a frequency (Hound mode: 1000 Hz, where the Fox listens for callers).
 */
export function autoSpot(lanes: Lane[], o: LaneOpts, nowHz: number, floor = 0): { hz: number; lane: Lane } | null {
  const usable = lanes.map((l) => ({ lo: Math.max(l.lo, floor), hi: l.hi })).filter((l) => l.hi - l.lo >= o.width);
  if (nowHz >= floor && usable.some((l) => nowHz >= l.lo && nowHz + o.width - 10 <= l.hi)) return null;
  return bestSpot(usable, o, nowHz);
}
