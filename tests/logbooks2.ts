// More than one logbook: grouping only; moves, deletes (QSOs kept), names.
import assert from 'node:assert/strict';
import { allBooks, bookCounts, deleteBook, shownBookOf, findActivationBook, moveToBook, suggestName, type LogbookDef } from '../src/log/logbooks';
assert.equal(suggestName({ basis: 'activation', date: '2026-12-25', sig: 'POTA', ref: 'US-4432' }), '2026-12-25-POTA-US-4432');
assert.equal(suggestName({ basis: 'day', date: '2026-12-25' }), '2026-12-25');
const books: LogbookDef[] = [{ id: 'a', name: 'Park', basis: 'activation', date: '2026-12-25', sig: 'POTA', ref: 'US-4432' }];
assert.equal(allBooks(books)[0].id, '', 'the main logbook is always there');
const qsos = [{ id: '1' }, { id: '2' }, { id: '3', book: 'a' }] as { id: string; book?: string }[];
assert.equal(moveToBook(qsos, new Set(['1', '2']), 'a'), 2);
assert.deepEqual([...bookCounts(qsos)], [['a', 3]]);
const left = deleteBook(books, qsos, 'a', '');
assert.equal(left.length, 0); assert.equal(qsos.length, 3, 'deleting a logbook keeps its QSOs'); assert.ok(qsos.every((q) => !q.book), 'they go to the main logbook');
assert.equal(deleteBook(books, qsos, '', 'a').length, 1, 'the main logbook can\'t be deleted');
assert.equal(findActivationBook(books, '2026-12-25', 'POTA', 'us-4432')?.id, 'a');
console.log('PASS  more than one logbook: move, delete (QSOs kept), names');
// Several programs and references in one activation logbook.
{
  const { activationBook, bookActs } = await import('../src/log/logbooks');
  const nb = activationBook('x', '2026-12-31', [{ sig: 'POTA', ref: 'us-1234' }, { sig: 'POTA', ref: 'US-1235' }, { sig: 'WWFF', ref: 'KFF-0001' }]);
  assert.equal(nb.name, '2026-12-31-POTA-US-1234-US-1235-WWFF-KFF-0001');
  assert.equal(nb.sig, 'POTA'); assert.equal(nb.ref, 'US-1234', 'the first, for older copies');
  assert.equal(bookActs(nb).length, 3);
  assert.equal(findActivationBook([nb], '2026-12-31', 'WWFF', 'kff-0001')?.id, 'x', 'found by any of its references');
  assert.equal(bookActs({ sig: 'SOTA', ref: 'W7A/MN-001' }).length, 1, 'an older single-reference logbook still reads');
  // A QSO whose logbook was deleted on another device shows in the main logbook (not nowhere).
assert.equal(shownBookOf({ book: 'gone' }, [{ id: '' }, { id: 'a' }]), '', 'an unknown logbook counts as the main one');
assert.equal(shownBookOf({ book: 'a' }, [{ id: '' }, { id: 'a' }]), 'a');
assert.equal(bookCounts([{ book: 'gone' }, {}, { book: 'a' }], [{ id: '' }, { id: 'a' }]).get(''), 2, 'counted with the main logbook');
console.log('PASS  activation logbooks with several programs and references');
}
