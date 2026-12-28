import type { Review, Session } from './backend/types';
import { plain } from './backend/books';
import { yearOf } from './ui';

export type Ribbon = 'Highest rated' | 'Most debated';
/** A book the club has read. Sessions on the same book in the same year count as one read. */
export interface Read {
  /** The latest of its finished sessions. */
  session: Session; sessions: Session[]; year: string;
  /** One for each member, newest first. */
  reviews: Review[]; ratings: number; average: number | null; unfinished: number; ribbons: Ribbon[];
}

const RIBBON_MIN = 3; // ratings a book needs before it can win a ribbon
const DEBATE_GAP = 2; // stars between the lowest and highest rating before a book counts as debated

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const starsOf = (r: Read) => r.reviews.flatMap((x) => x.stars ?? []);
const spread = (r: Read) => { const stars = starsOf(r); const m = mean(stars); return mean(stars.map((x) => (x - m) ** 2)); };

/** Every finished read, oldest first, with its ratings and ribbons. */
export function readsOf(sessions: Session[], reviews: Review[], now = Date.now()): Read[] {
  const groups = new Map<string, Session[]>();
  for (const s of [...sessions].sort((a, b) => a.startsAt - b.startsAt)) {
    if (s.endsAt >= now) continue;
    const key = `${yearOf(s)}|${plain(s.book)}|${plain(s.author)}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const reads = [...groups.values()].map((group): Read => {
    const ids = new Set(group.map((s) => s.id));
    const newest = new Map<string, Review>();
    for (const r of [...reviews].sort((a, b) => b.updatedAt - a.updatedAt)) if (ids.has(r.sessionId) && !newest.has(r.uid)) newest.set(r.uid, r);
    const all = [...newest.values()];
    const stars = all.flatMap((r) => r.stars ?? []);
    const session = group[group.length - 1];
    return { session, sessions: group, year: yearOf(session), reviews: all, ratings: stars.length, average: stars.length ? mean(stars) : null, unfinished: all.length - stars.length, ribbons: [] };
  }).sort((a, b) => a.session.startsAt - b.session.startsAt);

  const rated = reads.filter((r) => r.ratings >= RIBBON_MIN);
  // A tie goes to the book more members rated, then to the later read.
  const award = (ribbon: Ribbon, from: Read[], score: (r: Read) => number) =>
    from.sort((a, b) => score(b) - score(a) || b.ratings - a.ratings || b.session.startsAt - a.session.startsAt)[0]?.ribbons.push(ribbon);
  award('Highest rated', [...rated], (r) => r.average!);
  award('Most debated', rated.filter((r) => Math.max(...starsOf(r)) - Math.min(...starsOf(r)) >= DEBATE_GAP), spread);
  return reads;
}
