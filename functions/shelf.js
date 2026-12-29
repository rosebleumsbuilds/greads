// What people who aren't members can see of the bookshelf. Everything that leaves here is public,
// so it lists each field by name: never a review, a member, one person's rating, or a session's exact date and place.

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
 * Every finished book, oldest first. Sessions on the same book in the same year count once, and so does each
 * member, by their latest rating, as in src/shelf.ts. Times are in milliseconds.
 */
export function publicShelf(sessions, reviews, now = Date.now()) {
  const reads = new Map();
  for (const s of sessions.filter((x) => x.endsAt < now).sort((a, b) => a.startsAt - b.startsAt)) {
    const month = monthOf(s);
    const key = `${month.slice(0, 4)}|${plain(s.book)}|${plain(s.author)}`;
    reads.set(key, { s, month, ids: [...(reads.get(key)?.ids ?? []), s.id] });
  }
  const books = [...reads.values()].sort((a, b) => a.s.startsAt - b.s.startsAt).map(({ s, month, ids }) => {
    const latest = new Map();
    for (const r of reviews.filter((x) => ids.includes(x.sessionId)).sort((a, b) => a.updatedAt - b.updatedAt)) latest.set(r.uid, r.stars);
    const stars = [...latest.values()].filter((n) => n !== null);
    const average = stars.length >= MIN_RATINGS ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : null;
    // `findCover` is for sessions saved before covers were kept.
    return { title: s.book, author: s.author, cover: s.cover ?? null, findCover: s.cover === undefined && !!s.author, month, average };
  });
  return { books };
}
