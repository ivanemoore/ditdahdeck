// More than one logbook: grouping only; moves, deletes (QSOs kept), names.
import assert from 'node:assert/strict';
import { allBooks, bookCounts, deleteBook, findActivationBook, moveToBook, suggestName, type LogbookDef } from '../src/log/logbooks';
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
