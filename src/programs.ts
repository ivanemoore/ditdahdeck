// Program names, spelled one way everywhere (as Spothole spells them; Tiles on the Air is "Tiles").

/** Program names as Spothole uses them (Tiles on the Air is "Tiles"). */
export const PROGRAMS = ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'HOTA', 'GMA', 'HEMA', 'Tiles', 'PARC', 'DTMBA', 'JCC', 'DFCF', 'IIA', 'USI', 'Towers', 'WLOTA', 'ARLHS', 'WCA', 'BOTA', 'PPOTA', 'DXpedition', 'QRP', 'Satellite', 'Contest'];

const ALIASES: Record<string, string> = { WWTOTA: 'Towers', TOWERS: 'Towers' };
/** A Towers on the Air reference: country prefix with R, and 4 digits (OKR-1320, DLR-0123). */
export const TOWER_REF = /^[A-Z0-9]{2,3}R-\d{4}$/i;

/**
 * A program name in its usual spelling, whatever the case it was typed, imported or saved in: "TILES" and "tiles"
 * are "Tiles", "pota" is "POTA". Anything else comes back trimmed and in capitals, as programs are written in ADIF.
 */
export function canonSig(s: string, ref?: string): string {
  const t = String(s ?? '').trim(), u = t.toUpperCase();
  // "TOTA" is Towers on the Air in ADIF (MY_SIG=TOTA, as wwtota.com asks), but older DitDahDeck logs and settings used it
  // for Tiles on the Air: a tower reference (OKR-1320) says Towers; anything else stays Tiles.
  if (u === 'TOTA') return ref && ref.split(',').every((r) => TOWER_REF.test(r.trim())) ? 'Towers' : 'Tiles';
  return ALIASES[u] ?? PROGRAMS.find((p) => p.toUpperCase() === u) ?? u;
}
/** A program's name in ADIF SIG / MY_SIG: Towers on the Air is "TOTA" there (wwtota.com's log upload); the rest as they are. */
export const adifSig = (sig: string) => (sig === 'Towers' ? 'TOTA' : sig);

/** A reference in its usual form: a Tiles grid square as DM43cf, everything else in capitals. */
/** Programs whose references are written several ways (USI ME015S / ME015, ARLHS USA-640 / USA 640, WLOTA 1087 / LH-1087). */
export const NORMALIZED_REFS = new Set(['USI', 'ARLHS', 'WLOTA']);
export const canonRef = (sig: string, ref: string): string => {
  const r = String(ref ?? '').trim();
  const s = canonSig(sig);
  if (s === 'Tiles') return r.slice(0, 4).toUpperCase() + r.slice(4).toLowerCase();
  // US Islands: state and number (ME015); the lake/river/shore letter (ME015S) and a dash (ME-015) aren't part of it.
  if (s === 'USI') { const m = /^([A-Z]{2})\s*-?\s*(\d{1,3})[SLR]?$/i.exec(r); if (m) return `${m[1].toUpperCase()}${m[2].padStart(3, '0')}`; }
  // Lighthouses: ARLHS "USA-640" → "USA 640" (as Spothole writes it, so its look-ups find the light); WLOTA "LH 1087"
  // or "1087" → LH-1087.
  if (s === 'ARLHS') { const m = /^([A-Z]{3})\s*[- ]?\s*(\d{1,4})$/i.exec(r); if (m) return `${m[1].toUpperCase()} ${m[2].padStart(3, '0')}`; }
  if (s === 'WLOTA') { const m = /^(?:LH\s*-?\s*)?(\d{1,4})$/i.exec(r); if (m) return `LH-${m[1].padStart(4, '0')}`; }
  return r.toUpperCase();
};
