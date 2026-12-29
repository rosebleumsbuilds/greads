import { useEffect, useState } from 'react';
import backend from '#backend';
import type { PublicBook, PublicShelf } from '../backend/types';
import { YEAR } from '../challenge';
import { TABS } from '../tabs';
import { Average } from './Bookshelf';
import { BookCover, Credit } from './Challenge';

const INSIDE: [keyof typeof TABS, string][] = [
  ['home', 'One book a month, talked over at a good cafe. The invite lands in your calendar.'],
  ['talk', 'Chat about the book between meetups, with spoilers tucked out of sight.'],
  ['next', 'Suggest what we read next and vote. A member drawn at random makes the final pick.'],
  ['challenge', `Fill twelve slots in the ${YEAR} reading challenge, one book a month.`],
];

const monthName = (month: string) => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${month}-01`));

function Year({ year, books }: { year: string; books: PublicShelf['books'] }) {
  return (
    <section className="year" aria-labelledby={`read-${year}`}>
      <div className="title-row"><h3 id={`read-${year}`}>{year}</h3><span className="muted">{books.length} book{books.length === 1 ? '' : 's'}</span></div>
      <ul className="shelf">{books.map((b) => (
        <li key={b.month + b.title}>
          <div className="stand"><BookCover book={{ title: b.title, author: b.author, year: null, cover: b.cover }} look={b.findCover} /></div>
          <strong>{monthName(b.month)}</strong>
          <span className="title">{b.title}</span>
          <span>{b.average === null ? 'Too few ratings to show' : <><Average value={b.average} /> average</>}</span>
        </li>
      ))}</ul>
    </section>
  );
}

const Next = ({ book: b, onJoin }: { book: PublicBook; onJoin: () => void }) => (
  <div className="marquee reading">
    <BookCover book={{ title: b.title, author: b.author, year: null, cover: b.cover }} look={b.findCover} size="m" />
    <div>
      <h2>Reading now</h2>
      <p><strong>{b.title}</strong>{b.author && <> by {b.author}</>}</p>
      <p>We’re meeting about it in {monthName(b.month)}. Want to read along?</p>
      <button type="button" onClick={onJoin}>Ask to join</button>
    </div>
  </div>
);

/** For people who aren't members yet: under the sign-in form, and on a page of its own at /shelf. The server sends only what anyone may see. */
export function Welcome({ onJoin }: { onJoin: () => void }) {
  const [books, setBooks] = useState<PublicShelf['books']>([]);
  const [places, setPlaces] = useState<PublicShelf['places']>([]);
  const [next, setNext] = useState<PublicBook | null>(null);
  // Without a shelf the rest still makes sense, so a failure isn't worth showing.
  useEffect(() => { let live = true; backend.publicShelf().then((s) => { if (live) { setBooks(s.books); setPlaces(s.places); setNext(s.next); } }, console.error); return () => { live = false; }; }, []);
  const [latest, ...earlier] = [...new Set(books.map((b) => b.month.slice(0, 4)))].reverse();
  const of = (year: string) => <Year key={year} year={year} books={books.filter((b) => b.month.startsWith(year))} />;
  return (
    <section className="welcome cafe" aria-label="About the club">
      <div className="page">
        {next && <Next book={next} onJoin={onJoin} />}
        {latest && <>
          <h2 className="tab-title">{TABS.shelf.name}<small>Books we’ve read and talked about, and what we gave them</small></h2>
          {of(latest)}
          {earlier.length > 0 && <details><summary>Earlier years</summary>{earlier.map(of)}</details>}
          <Credit />
        </>}
        {places.length > 0 && <>
          <h2 className="tab-title">Where we meet<small>Cafes we’ve been to so far</small></h2>
          <ul className="inside">{places.map((p) => (
            <li key={p.city}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={TABS.setting.icon} /></svg><div><h3>{p.city}</h3><p>{p.cafes.join(', ')}</p></div></li>
          ))}</ul>
        </>}
        <h2 className="tab-title">Inside the club</h2>
        <ul className="inside">{INSIDE.map(([tab, text]) => (
          <li key={tab}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={TABS[tab].icon} /></svg><div><h3>{TABS[tab].name}</h3><p>{text}</p></div></li>
        ))}</ul>
        <div className="marquee invite">
          <h2>There’s a seat for you</h2>
          <p>Ask to join, verify your email, and the book club leader will review your request.</p>
          <button type="button" onClick={onJoin}>Ask to join</button>
          <p><small>Reviews, discussions and member profiles stay between members.</small></p>
        </div>
      </div>
    </section>
  );
}
