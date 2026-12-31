// More than one logbook. A logbook only groups QSOs: every logbook counts for the stats, worked-before, references,
// awards and the map. One is active (new QSOs go into it); the main logbook (id '') always exists. Logbooks are kept in
// the settings and each QSO carries its logbook's id, so both sync between devices.
export interface LogbookDef {
  id: string;
  name: string;
  /** What it's for: an activation, a day, an event, or nothing in particular. */
  basis: 'activation' | 'day' | 'event' | 'generic';
  date?: string;          // YYYY-MM-DD
  /** The first program and reference (kept for older copies); `acts` has them all. */
  sig?: string; ref?: string;
  /** Every program and reference of the activation (an n-fer, or several programs at one place). */
  acts?: { sig: string; ref: string }[];
  event?: string;
}
/** A logbook's programs and references: `acts`, or the single sig/ref of an older one. */
export const bookActs = (b: Pick<LogbookDef, 'sig' | 'ref' | 'acts'>): { sig: string; ref: string }[] =>
  b.acts?.length ? b.acts : b.sig ? [{ sig: b.sig, ref: b.ref ?? '' }] : [];
export const MAIN_BOOK: LogbookDef = { id: '', name: 'Main logbook', basis: 'generic' };
export const bookId = () => `lb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The suggested name: "2026-12-25-POTA-US-4432", "2026-12-25", "13 Colonies 2026". */
export function suggestName(b: Pick<LogbookDef, 'basis' | 'date' | 'sig' | 'ref' | 'event' | 'acts'>): string {
  if (b.basis === 'activation') {
    // One program: "2026-12-25-POTA-US-4432-US-4433"; several: "2026-12-25-POTA-US-4432-WWFF-KFF-1234".
    const acts = bookActs(b).filter((a) => a.sig);
    const parts: string[] = [];
    for (const a of acts) { if (parts.length === 0 || acts[acts.indexOf(a) - 1]?.sig !== a.sig) parts.push(a.sig); if (a.ref) parts.push(a.ref); }
    return [b.date, ...parts].filter(Boolean).join('-') || 'Activation';
  }
  if (b.basis === 'day') return b.date || 'Day';
  if (b.basis === 'event') return [b.event, b.date?.slice(0, 4)].filter(Boolean).join(' ') || 'Event';
  return 'Logbook';
}
export function allBooks(list: LogbookDef[] | undefined): LogbookDef[] { return [MAIN_BOOK, ...(list ?? [])]; }
export const bookOf = (q: { book?: string }) => q.book ?? '';
/** The logbook a QSO shows in: its own, or the main one when its logbook is gone (deleted on another device, say). */
export const shownBookOf = (q: { book?: string }, books: { id: string }[]) => { const b = q.book ?? ''; return b && books.some((x) => x.id === b) ? b : ''; };
/** How many QSOs each logbook holds. */
export function bookCounts(qsos: { book?: string }[], books?: { id: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const q of qsos) { const b = books ? shownBookOf(q, books) : bookOf(q); m.set(b, (m.get(b) ?? 0) + 1); }
  return m;
}
/** Move QSOs to a logbook (the main one: ''). Returns how many changed. */
export function moveToBook(qsos: { id: string; book?: string }[], ids: Set<string>, to: string): number {
  let n = 0;
  for (const q of qsos) if (ids.has(q.id) && bookOf(q) !== to) { if (to) q.book = to; else delete q.book; n++; }
  return n;
}
/** Delete a logbook: its QSOs go to `into` (never deleted with it). */
export function deleteBook(books: LogbookDef[], qsos: { id: string; book?: string }[], id: string, into: string): LogbookDef[] {
  if (!id) return books; // the main logbook stays
  for (const q of qsos) if (bookOf(q) === id) { if (into && into !== id) q.book = into; else delete q.book; }
  return books.filter((b) => b.id !== id);
}
/** A logbook for an activation on a day, if there's one already. */
export const findActivationBook = (books: LogbookDef[] | undefined, date: string, sig: string, ref: string) =>
  (books ?? []).find((b) => b.basis === 'activation' && b.date === date && bookActs(b).some((a) => a.sig === sig && a.ref.toUpperCase() === ref.toUpperCase()));
/** A new activation logbook from programs and references (sig/ref = the first, for older copies). */
export function activationBook(id: string, date: string, acts: { sig: string; ref: string }[], name?: string): LogbookDef {
  const clean = acts.filter((a) => a.sig).map((a) => ({ sig: a.sig, ref: a.ref.trim().toUpperCase() }));
  const b: LogbookDef = { id, name: '', basis: 'activation', date, ...(clean[0] ? { sig: clean[0].sig, ref: clean[0].ref || undefined } : {}), ...(clean.length > 1 ? { acts: clean } : {}) };
  b.name = name?.trim() || suggestName(b);
  return b;
}
