import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import backend from '#backend';
import type { Review, Session } from '../backend/types';
import { readsOf, type Read } from '../shelf';
import { SpoilerInput, Spoilers } from '../spoilers';
import { Author, Avatar, Confirm, Empty, Loading, Problem, TabTitle, dateOf, monthOf, submit, useAction, useClub, useLive } from '../ui';
import { BookCover, Credit } from './Challenge';

const MAX_REVIEW = 140;
const DNF = 'Didn’t finish';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A club book's cover. Sessions saved before covers were kept have theirs looked up. */
export const SessionCover = ({ s, size }: { s: Session; size?: 'm' | 'l' }) => (
  <BookCover book={{ title: s.book, author: s.author, year: null, cover: s.cover ?? null }} look={s.cover === undefined && !!s.author} size={size} />
);

function useReads() {
  const { sessions } = useClub();
  const { value, error } = useLive<Review[]>((cb, err) => backend.watchReviews(cb, err), []);
  const reads = useMemo(() => (sessions ? readsOf(sessions, value ?? []) : null), [sessions, value]);
  return { reads, error, loaded: !!value };
}

/** One shelf for each year, newest year first, with its books in the order they were read. */
export function BookshelfPage() {
  const { reads, error, loaded } = useReads();
  const years = [...new Set(reads?.map((r) => r.year))].reverse();
  return (
    <div className="cafe back-room library"><div className="page">
      <TabTitle tab="shelf" />
      <p className="lead">Every book we’ve read, in the order we read them. Tap one to see what members thought, or to rate it yourself.</p>
      <Problem>{error}</Problem>
      {!reads || (!loaded && !error) ? <Loading /> : !reads.length ? <Empty title="The shelf is empty"><p>Books land here when their session ends.</p></Empty>
        : years.map((year) => {
          const books = reads.filter((r) => r.year === year);
          return (
            <section key={year} className="year" aria-labelledby={`year-${year}`}>
              <div className="title-row"><h2 id={`year-${year}`}>{year}</h2><span className="muted">{plural(books.length, 'book')}</span></div>
              <ul className="shelf">{books.map((r) => <li key={r.session.id}><ShelfBook r={r} /></li>)}</ul>
            </section>
          );
        })}
      {!!reads?.length && <Credit />}
    </div></div>
  );
}

const ShelfBook = ({ r }: { r: Read }) => (
  <Link to={`/sessions/${r.session.id}`}>
    <div className="stand"><SessionCover s={r.session} />{r.ribbons.length > 0 && <div className="ribbons">{r.ribbons.map((x) => <b key={x} className={x === 'Highest rated' ? 'top-rated' : ''}>{x}</b>)}</div>}</div>
    <strong>{monthOf(r.session)}</strong>
    <span className="title">{r.session.book}</span>
    <span>{r.average === null ? 'No ratings yet' : <><Average value={r.average} /> ({plural(r.ratings, 'rating')})</>}</span>
    {r.unfinished > 0 && <span>{r.unfinished} didn’t finish</span>}
  </Link>
);

export const Average = ({ value }: { value: number }) => <span className="average"><i aria-hidden="true">★</i> {value.toFixed(1)}<span className="sr"> out of 5 stars</span></span>;
const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={plural(n, 'star')}>{'★'.repeat(n)}<span>{'★'.repeat(5 - n)}</span></span>;

/** What members gave a book, on its session page once the session has ended. */
export function Reviews({ session }: { session: Session }) {
  const { me, isLeader } = useClub();
  const { reads, error, loaded } = useReads();
  const [editing, setEditing] = useState(false);
  const read = reads?.find((r) => r.sessions.some((s) => s.id === session.id));
  if (!read) return null;
  const mine = read.reviews.find((r) => r.uid === me.uid);
  const others = read.reviews.filter((r) => r !== mine);
  return (
    <section className="reviews" aria-labelledby="reviews">
      <h2 id="reviews">Ratings and reviews</h2>
      <Problem>{error}</Problem>
      {!loaded ? !error && <Loading /> : <>
        {read.ribbons.length > 0 && <p className="ribbons">{read.ribbons.map((x) => <b key={x} className={x === 'Highest rated' ? 'top-rated' : ''}>{x}</b>)}</p>}
        <p>{read.average === null ? 'No ratings yet.' : <><Average value={read.average} /> from {plural(read.ratings, 'rating')}.</>}{read.unfinished > 0 && ` ${read.unfinished} didn’t finish.`}</p>
        {read.sessions.length > 1 && <p>We met about this book {read.sessions.length} times: {read.sessions.map((s, i) => <span key={s.id}>{i > 0 && '; '}{s.id === session.id ? dateOf(s) : <Link to={`/sessions/${s.id}`}>{dateOf(s)}</Link>}</span>)}.</p>}
        {(!mine || editing) && <ReviewForm key={mine?.id ?? 'new'} mine={mine} onSave={(stars, text) => backend.saveReview(mine?.sessionId ?? read.session.id, stars, text)} onDone={() => setEditing(false)} />}
        <ul className="comments">
          {mine && !editing && <Row r={mine}><button type="button" className="quiet" onClick={() => setEditing(true)}>Edit</button>
            <Confirm label="Remove" question="Remove your rating and review?" yes="Remove mine" onYes={() => backend.deleteReview(mine.id)} /></Row>}
          {others.map((r) => <Row key={r.id} r={r}>{isLeader && <Confirm label="Remove" question="Remove this member’s rating and review? This can’t be undone." yes="Remove it" onYes={() => backend.deleteReview(r.id)} />}</Row>)}
        </ul>
      </>}
    </section>
  );
}

function Row({ r, children }: { r: Review; children: React.ReactNode }) {
  const { byId } = useClub();
  return (
    <li>
      <div className="under"><div className="byline"><Avatar profile={byId.get(r.uid)} size={44} /><div><Author uid={r.uid} />{r.stars === null ? <span className="dnf">{DNF}</span> : <Stars n={r.stars} />}</div></div><div>{children}</div></div>
      {r.text && <p><Spoilers text={r.text} /></p>}
    </li>
  );
}

function ReviewForm({ mine, onSave, onDone }: { mine?: Review; onSave: (stars: number | null, text: string) => Promise<void>; onDone: () => void }) {
  const [stars, setStars] = useState<number | null | undefined>(mine?.stars); // null is "didn't finish", undefined is no answer yet
  const [text, setText] = useState(mine?.text ?? '');
  const { busy, error, run } = useAction();
  const save = async () => { if (stars !== undefined && await run(() => onSave(stars, text.trim().replace(/\s+/g, ' ')))) onDone(); };
  return (
    <form className="panel" onSubmit={submit(save)}>
      <fieldset className="rate"><legend>{mine ? 'Change your rating' : 'How was it?'}</legend>
        {[1, 2, 3, 4, 5].map((n) => <label key={n} className={stars && n <= stars ? 'star on' : 'star'}><input className="sr" type="radio" name="stars" checked={stars === n} onChange={() => setStars(n)} /><span className="sr">{plural(n, 'star')}</span><i aria-hidden="true">★</i></label>)}
        <label className={stars === null ? 'gave-up on' : 'gave-up'}><input className="sr" type="radio" name="stars" checked={stars === null} onChange={() => setStars(null)} />{DNF}</label>
      </fieldset>
      <SpoilerInput label="One-line review (optional)" rows={2} max={MAX_REVIEW} value={text} onChange={setText}><small>{text.length} of {MAX_REVIEW}</small></SpoilerInput>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy || stars === undefined}>{busy ? 'Saving…' : 'Save'}</button>{mine && <button type="button" className="quiet" onClick={onDone}>Cancel</button>}</div>
    </form>
  );
}
