// Program names, spelled one way everywhere (as Spothole spells them; Tiles on the Air is "Tiles").

/** Program names as Spothole uses them (Tiles on the Air is "Tiles"). */
export const PROGRAMS = ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HOTA', 'GMA', 'HEMA', 'Tiles', 'PARC', 'DTMBA', 'JCC', 'DFCF', 'IIA', 'USI', 'DXpedition', 'QRP', 'Satellite', 'Contest'];

const ALIASES: Record<string, string> = { TOTA: 'Tiles' };

/**
 * A program name in its usual spelling, whatever the case it was typed, imported or saved in: "TILES" and "tiles"
 * are "Tiles", "pota" is "POTA". Anything else comes back trimmed and in capitals, as programs are written in ADIF.
 */
export function canonSig(s: string): string {
  const t = String(s ?? '').trim(), u = t.toUpperCase();
  return ALIASES[u] ?? PROGRAMS.find((p) => p.toUpperCase() === u) ?? u;
}

/** A reference in its usual form: a Tiles grid square as DM43cf, everything else in capitals. */
export const canonRef = (sig: string, ref: string): string => {
  const r = String(ref ?? '').trim();
  const s = canonSig(sig);
  if (s === 'Tiles') return r.slice(0, 4).toUpperCase() + r.slice(4).toLowerCase();
  // US Islands: state and number (ME015); the lake/river/shore letter (ME015S) and a dash (ME-015) aren't part of it.
  if (s === 'USI') { const m = /^([A-Z]{2})\s*-?\s*(\d{1,3})[SLR]?$/i.exec(r); if (m) return `${m[1].toUpperCase()}${m[2].padStart(3, '0')}`; }
  return r.toUpperCase();
};
