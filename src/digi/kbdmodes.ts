// The keyboard modes' names and settings, kept apart from their decoders so the screen can list them before the
// decoders load (they load the first time a keyboard mode is used: kbdcodecs.ts).
export const PSK_BAUDS: Record<string, number> = { PSK31: 31.25, PSK63: 62.5, PSK125: 125 };
export interface OliviaMode { tones: number; bw: number; contestia?: boolean }
export const OLIVIA_MODES: OliviaMode[] = [
  { tones: 4, bw: 125 }, { tones: 4, bw: 250 }, { tones: 8, bw: 250 }, { tones: 8, bw: 500 },
  { tones: 16, bw: 500 }, { tones: 16, bw: 1000 }, { tones: 32, bw: 1000 },
];
export const CONTESTIA_MODES: OliviaMode[] = [
  { tones: 4, bw: 125 }, { tones: 4, bw: 250 }, { tones: 8, bw: 250 }, { tones: 4, bw: 500 }, { tones: 8, bw: 500 },
  { tones: 16, bw: 500 }, { tones: 8, bw: 1000 }, { tones: 16, bw: 1000 }, { tones: 32, bw: 1000 },
].map((m) => ({ ...m, contestia: true }));
export const oliviaName = (m: OliviaMode) => `${m.tones}/${m.bw}`;
export interface MfskMode { name: 'MFSK16' | 'MFSK32'; symlen: number; basetone: number; tones: number; depth: number; preamble: number }
export const MFSK_MODES: Record<string, MfskMode> = {
  MFSK16: { name: 'MFSK16', symlen: 512, basetone: 64, tones: 16, depth: 10, preamble: 107 },
  MFSK32: { name: 'MFSK32', symlen: 256, basetone: 32, tones: 16, depth: 10, preamble: 107 },
};
export interface ThorMode { name: string; sr: number; symlen: number; ds: number }
export const THOR_MODES: Record<string, ThorMode> = {
  THOR8: { name: 'THOR8', sr: 8000, symlen: 1024, ds: 2 },
  THOR11: { name: 'THOR11', sr: 11025, symlen: 1024, ds: 1 },
  THOR16: { name: 'THOR16', sr: 8000, symlen: 512, ds: 1 },
  THOR22: { name: 'THOR22', sr: 11025, symlen: 512, ds: 1 },
};
