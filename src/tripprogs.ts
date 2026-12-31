/** Every program whose references Spothole can find by place (its refs?bbox list; HEMA, BOTA and USI have none). */
export const TRIP_PROGRAMS = ['POTA', 'SOTA', 'WWFF', 'WWBOTA', 'LLOTA', 'GMA', 'HOTA', 'PARC', 'Towers', 'WLOTA', 'ARLHS', 'WCA', 'PPOTA', 'IOTA'];
/** The programs button's label: "POTA, SOTA", "All programs", "No programs" or "6 programs". */
export function progLabel(picked: string[]): string {
  if (!picked.length) return 'No programs';
  if (picked.length === TRIP_PROGRAMS.length) return 'All programs';
  return picked.length <= 3 ? picked.join(', ') : `${picked.length} programs`;
}
