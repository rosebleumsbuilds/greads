// What people who aren't members can see of the bookshelf. Everything that leaves here is public,
// so it lists each field by name: never a review, a member, one person's rating, or when and where the club is meeting next.

export const MIN_RATINGS = 3; // with fewer, an average could give away what one member thought

const plain = (t) => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
function monthOf(s) {
  const month = (timeZone) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(s.startsAt);
    return ['year', 'month'].map((type) => parts.find((p) => p.type === type).value).join('-');
  };
  try { return month(s.timeZone); } catch { return month('UTC'); }
}

/**
 * Where finished sessions were, by city, the most visited first. A place shows only if its session has a city,
 * so leaders can leave the city out to keep somewhere private, such as a member's home.
 */
function citiesOf(finished) {
  const cities = new Map();
  for (const s of [...finished].sort((a, b) => a.startsAt - b.startsAt)) {
    const name = s.city?.trim();
    if (!name) continue;
    const key = plain(name).replace(/(?<=.)city$/, ''); // "Makati" and "Makati City" are one place
    const city = cities.get(key) ?? { visits: 0, cafes: new Map() };
    city.name = name; city.visits++;
    const cafe = city.cafes.get(plain(s.venue)) ?? { visits: 0 };
    city.cafes.set(plain(s.venue), { name: s.venue, visits: cafe.visits + 1 });
    cities.set(key, city);
  }
  const often = (list) => [...list.values()].sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  return often(cities).map((c) => ({ city: c.name, cafes: often(c.cafes).map((x) => x.name) }));
}

// `findCover` is for sessions saved before covers were kept.
const bookOf = (s) => ({ title: s.book, author: s.author, cover: s.cover ?? null, findCover: s.cover === undefined && !!s.author, month: monthOf(s) });

/**
 * `next` is the book for the coming session, or null. `books` is every finished book, oldest first. `places` is where the club has met. Sessions on the same book in the same year count once, and so does each
 * member, by their latest rating, as in src/shelf.ts. Times are in milliseconds.
 */
export function publicShelf(sessions, reviews, now = Date.now()) {
  const reads = new Map();
  for (const s of sessions.filter((x) => x.endsAt < now).sort((a, b) => a.startsAt - b.startsAt)) {
    const key = `${monthOf(s).slice(0, 4)}|${plain(s.book)}|${plain(s.author)}`;
    reads.set(key, { s, ids: [...(reads.get(key)?.ids ?? []), s.id] });
  }
  const books = [...reads.values()].sort((a, b) => a.s.startsAt - b.s.startsAt).map(({ s, ids }) => {
    const latest = new Map();
    for (const r of reviews.filter((x) => ids.includes(x.sessionId)).sort((a, b) => a.updatedAt - b.updatedAt)) latest.set(r.uid, r.stars);
    const stars = [...latest.values()].filter((n) => n !== null);
    const average = stars.length >= MIN_RATINGS ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : null;
    return { ...bookOf(s), average };
  });
  const [coming] = sessions.filter((x) => x.endsAt >= now).sort((a, b) => a.startsAt - b.startsAt);
  return { next: coming ? bookOf(coming) : null, books, places: citiesOf(sessions.filter((x) => x.endsAt < now)) };
}
