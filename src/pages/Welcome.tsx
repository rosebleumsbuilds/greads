import { useEffect, useState, type Ref } from 'react';
import backend from '#backend';
import type { PublicBook } from '../backend/types';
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

function Year({ year, books }: { year: string; books: PublicBook[] }) {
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

/** Under the sign-in form, for people who aren't members yet. The server sends only what anyone may see. */
export function Welcome({ onJoin, ref }: { onJoin: () => void; ref: Ref<HTMLElement> }) {
  const [books, setBooks] = useState<PublicBook[]>([]);
  // Without a shelf the rest still makes sense, so a failure isn't worth showing.
  useEffect(() => { let live = true; backend.publicShelf().then((s) => { if (live) setBooks(s.books); }, console.error); return () => { live = false; }; }, []);
  const [latest, ...earlier] = [...new Set(books.map((b) => b.month.slice(0, 4)))].reverse();
  const of = (year: string) => <Year key={year} year={year} books={books.filter((b) => b.month.startsWith(year))} />;
  return (
    <section ref={ref} className="welcome cafe" aria-label="About the club" tabIndex={-1}>
      <div className="page">
        {latest && <>
          <h2 className="tab-title">{TABS.shelf.name}<small>Books we’ve read and talked about, and what we gave them</small></h2>
          {of(latest)}
          {earlier.length > 0 && <details><summary>Earlier years</summary>{earlier.map(of)}</details>}
          <Credit />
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
