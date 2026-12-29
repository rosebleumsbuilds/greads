import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicShelf } from '../functions/shelf.js';

const now = Date.parse('2027-03-15T00:00:00Z');
const session = (id, book, start, over = {}) => ({
  id, book, author: 'An Author', cover: 'ol:1', selectedBy: 'Ana', selectedById: 'ana', venue: 'Corner Cafe', address: '1 Sample St', details: 'Secret note',
  lat: 1, lng: 2, timeZone: 'Asia/Manila', startsAt: Date.parse(start), endsAt: Date.parse(start) + 72e5, ...over,
});
const rate = (sessionId, uid, stars, updatedAt = 1) => ({ id: `${sessionId}_${uid}`, sessionId, uid, stars, text: 'My review', updatedAt });

test('the public shelf gives only the book, its month and an average', () => {
  const { books } = publicShelf([session('a', 'Kindred', '2026-11-30T17:00:00Z')], [rate('a', 'ana', 5), rate('a', 'ben', 4), rate('a', 'cara', 4), rate('a', 'dan', null)], now);
  assert.deepEqual(books, [{ title: 'Kindred', author: 'An Author', cover: 'ol:1', findCover: false, month: '2026-12', average: 4.3 }]); // already December in Manila
});

test('the next book gives its month, but not its date, place or who picked it', () => {
  const sessions = [session('later', 'Later', '2027-05-10T07:00:00Z'), session('soon', 'Emma', '2027-04-10T07:00:00Z'), session('done', 'Kindred', '2026-12-01T07:00:00Z')];
  assert.deepEqual(publicShelf(sessions, [], now).next, { title: 'Emma', author: 'An Author', cover: 'ol:1', findCover: false, month: '2027-04' });
  assert.equal(publicShelf([sessions[2]], [], now).next, null);
});

test('places show their name and city once a session is over, most visited first, and only if they have a city', () => {
  const at = (id, start, venue, city) => session(id, id, start, { venue, city });
  const { places } = publicShelf([
    at('a', '2026-10-01T07:00:00Z', 'Zed Coffee', 'Makati'), at('b', '2026-11-01T07:00:00Z', 'Bean There', 'Makati City'), at('c', '2026-12-01T07:00:00Z', 'Zed Coffee', 'Makati City'),
    at('d', '2027-01-01T07:00:00Z', 'Kettle', 'Quezon City'), at('e', '2027-02-01T07:00:00Z', 'Ana’s home', ''), at('f', '2027-02-02T07:00:00Z', 'Ben’s home', undefined), at('g', '2027-04-01T07:00:00Z', 'Next Cafe', 'Pasig'),
  ], [], now);
  assert.deepEqual(places, [{ city: 'Makati City', cafes: ['Zed Coffee', 'Bean There'] }, { city: 'Quezon City', cafes: ['Kettle'] }]);
});

test('an average needs three finished readers, so nobody’s own rating shows', () => {
  const average = (...reviews) => publicShelf([session('a', 'Kindred', '2026-12-01T07:00:00Z')], reviews, now).books[0].average;
  assert.equal(average(), null);
  assert.equal(average(rate('a', 'ana', 5), rate('a', 'ben', 1), rate('a', 'cara', null)), null);
  assert.equal(average(rate('a', 'ana', 5), rate('a', 'ben', 1), rate('a', 'cara', 3)), 3);
});

test('upcoming books stay off it, and two sessions on one book count once with each member’s latest rating', () => {
  const sessions = [session('b2', 'Pachinko!', '2027-02-10T07:00:00Z'), session('next', 'Not yet', '2027-04-10T07:00:00Z'), session('b1', 'Pachinko', '2027-01-10T07:00:00Z', { cover: undefined, timeZone: 'Nowhere' })];
  const { books } = publicShelf(sessions, [rate('b1', 'ana', 1, 1), rate('b2', 'ana', 5, 2), rate('b1', 'ben', 5), rate('b2', 'cara', 5), rate('next', 'dan', 1)], now);
  assert.deepEqual(books.map((b) => [b.title, b.month, b.average]), [['Pachinko!', '2027-02', 5]]);
  assert.equal(publicShelf([sessions[2]], [], now).books[0].findCover, true);
});
