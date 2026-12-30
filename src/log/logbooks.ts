// More than one logbook. A logbook only groups QSOs: every logbook counts for the stats, worked-before, references,
// awards and the map. One is active (new QSOs go into it); the main logbook (id '') always exists. Logbooks are kept in
// the settings and each QSO carries its logbook's id, so both sync between devices.
export interface LogbookDef {
  id: string;
  name: string;
  /** What it's for: an activation, a day, an event, or nothing in particular. */
  basis: 'activation' | 'day' | 'event' | 'generic';
  date?: string;          // YYYY-MM-DD
  sig?: string; ref?: string;
  event?: string;
}
export const MAIN_BOOK: LogbookDef = { id: '', name: 'Main logbook', basis: 'generic' };
export const bookId = () => `lb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The suggested name: "2026-12-25-POTA-US-4432", "2026-12-25", "13 Colonies 2026". */
export function suggestName(b: Pick<LogbookDef, 'basis' | 'date' | 'sig' | 'ref' | 'event'>): string {
  if (b.basis === 'activation') return [b.date, b.sig, b.ref].filter(Boolean).join('-') || 'Activation';
  if (b.basis === 'day') return b.date || 'Day';
  if (b.basis === 'event') return [b.event, b.date?.slice(0, 4)].filter(Boolean).join(' ') || 'Event';
  return 'Logbook';
}
export function allBooks(list: LogbookDef[] | undefined): LogbookDef[] { return [MAIN_BOOK, ...(list ?? [])]; }
export const bookOf = (q: { book?: string }) => q.book ?? '';
/** How many QSOs each logbook holds. */
export function bookCounts(qsos: { book?: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const q of qsos) m.set(bookOf(q), (m.get(bookOf(q)) ?? 0) + 1);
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
  (books ?? []).find((b) => b.basis === 'activation' && b.date === date && b.sig === sig && (b.ref ?? '').toUpperCase() === ref.toUpperCase());
