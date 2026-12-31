// JS8's speeds and sync patterns, and how it writes an SNR: what the screen needs before the JS8 codec loads (the
// codec, js8.ts and varicode.ts, loads the first time JS8 is used).
export interface Js8Submode {
  name: 'Normal' | 'Fast' | 'Turbo' | 'Slow' | 'Ultra';
  /** JS8Call's submode number (0 Normal, 1 Fast, 2 Turbo, 4 Slow, 8 Ultra). */
  id: number;
  costas: 'original' | 'modified';
  /** Samples a symbol at 12 kHz. */
  nsps: number;
  /** Cycle length, seconds. */
  txSeconds: number;
  /** Transmission starts this long after the cycle starts. */
  startDelayMs: number;
  ndownsps: number; ndd: number; jz: number; astart: number; basesub: number; azFactor: number;
}

export const JS8_SUBMODES: Record<Js8Submode['name'], Js8Submode> = {
  Normal: { name: 'Normal', id: 0, costas: 'original', nsps: 1920, txSeconds: 15, startDelayMs: 500, ndownsps: 32, ndd: 100, jz: 62, astart: 0.5, basesub: 40, azFactor: 0.64 },
  Fast: { name: 'Fast', id: 1, costas: 'modified', nsps: 1200, txSeconds: 10, startDelayMs: 200, ndownsps: 20, ndd: 100, jz: 144, astart: 0.2, basesub: 39, azFactor: 0.8 },
  Turbo: { name: 'Turbo', id: 2, costas: 'modified', nsps: 600, txSeconds: 6, startDelayMs: 100, ndownsps: 12, ndd: 120, jz: 172, astart: 0.1, basesub: 38, azFactor: 0.6 },
  Slow: { name: 'Slow', id: 4, costas: 'modified', nsps: 3840, txSeconds: 30, startDelayMs: 500, ndownsps: 32, ndd: 94, jz: 32, astart: 0.5, basesub: 42, azFactor: 0.64 },
  Ultra: { name: 'Ultra', id: 8, costas: 'modified', nsps: 384, txSeconds: 4, startDelayMs: 100, ndownsps: 12, ndd: 125, jz: 250, astart: 0.1, basesub: 36, azFactor: 0.64 },
};

export const COSTAS: Record<Js8Submode['costas'], number[][]> = {
  original: [[4, 2, 5, 6, 1, 3, 0], [4, 2, 5, 6, 1, 3, 0], [4, 2, 5, 6, 1, 3, 0]],
  modified: [[0, 6, 2, 3, 5, 4, 1], [1, 5, 0, 2, 3, 6, 4], [2, 5, 0, 6, 4, 1, 3]],
};

export function formatSnr(snr: number): string {
  if (snr < -60 || snr > 60) return '';
  const a = Math.abs(snr);
  return snr >= 0 ? `+${String(a).padStart(2, '0')}` : `-${String(a).padStart(2, '0')}`;
}
