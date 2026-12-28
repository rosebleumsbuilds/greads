import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Book, ChallengeBooks } from '../backend/types';
import { PROMPTS, YEAR } from '../challenge';
import { Confirm, Cover, Empty, Field, Loading, Problem, monthOf, submit, useAction, useClub, useLive } from '../ui';

const useMyBooks = () => useLive<ChallengeBooks>((cb, err) => backend.watchChallenge(YEAR, cb, err), []);
export const credit = (b: Book) => [b.author, b.year && `(${b.year})`].filter(Boolean).join(' ');

/** The real cover, or a drawn one when there isn't any. `look` searches for a missing cover. */
export function BookCover({ book, look = false }: { book: Book; look?: boolean }) {
  const [cover, setCover] = useState(book.cover);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let live = true;
    setCover(book.cover); setBroken(false);
    if (!book.cover && look) backend.findBooks(book.title, book.author).then((b) => { if (live && b[0]) setCover(b[0].cover); }, () => {});
    return () => { live = false; };
  }, [book.title, book.author, book.cover, look]);
  return cover && !broken ? <img className="jacket" src={backend.coverUrl(cover)} alt="" loading="lazy" onError={() => setBroken(true)} /> : <Cover title={book.title} author={book.author} />;
}

export const Credit = () => <small className="credit">Covers from <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Open Library</a> and <a href="https://books.google.com" target="_blank" rel="noreferrer">Google Books</a></small>;

/** The poster on the home page: twelve slots, each opening its prompt. */
export function Challenge() {
  const { value, error } = useMyBooks();
  const done = PROMPTS.filter((p) => value?.[p.id]).length;
  return (
    <section className="challenge floor" aria-labelledby="challenge">
      <div className="poster">
        <h2 id="challenge">{YEAR} reading challenge</h2>
        <p className="script">Read one book a month!</p>
        <p className="tally">{done === PROMPTS.length ? 'All 12 read. You did it!' : done ? `${done} of ${PROMPTS.length} read` : 'Tap a slot to see its prompt and add a book.'}</p>
        <Problem>{error}</Problem>
        <ul className="slots">{PROMPTS.map((p) => {
          const b = value?.[p.id];
          return <li key={p.id}><Link to={`/challenge/${p.id}`} aria-label={`${p.label}. ${b ? `Your book: ${b.title}` : 'Empty'}`}>
            <div className="slot">{b ? <BookCover book={b} /> : <span aria-hidden="true">+</span>}</div><strong>{p.label}</strong></Link></li>;
        })}</ul>
        <Credit />
      </div>
    </section>
  );
}

export function PromptPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { value, error } = useMyBooks();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Book | null>(null);
  const slot = useRef<HTMLElement>(null);
  const p = PROMPTS.find((x) => x.id === id);
  if (!p) return <div className="page"><Empty title="This prompt isn’t here"><Link to="/">Back to the challenge</Link></Empty></div>;
  const mine = value?.[id];
  const close = () => { setEditing(false); setDraft(null); };
  const add = async (b: Book) => {
    await backend.setChallengeBook(YEAR, id, b);
    close(); nav('/');
    setTimeout(() => document.getElementById('challenge')?.scrollIntoView({ block: 'start' }), 50);
  };
  const use = (b: Book) => {
    setDraft(b); setEditing(true);
    slot.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  return (
    <div className="page narrow">
      <Link to="/" className="back">{YEAR} reading challenge</Link>
      <h1>A book {p.label[0].toLowerCase() + p.label.slice(1)}</h1>
      <p className="lead">{p.about}</p>
      <h2>Ask yourself</h2>
      <ul className="asks">{p.ask.map((q) => <li key={q}>{q}</li>)}</ul>
      <section ref={slot} className="my-slot">
        <h2>Your book</h2>
        <Problem>{error}</Problem>
        {!value && !error ? <Loading /> : mine && !editing ? (
          <div className="book-head"><div className="slot"><BookCover book={mine} /></div><div><h3>{mine.title}</h3><p>{credit(mine)}</p>
            <div className="row"><button type="button" onClick={() => { setDraft(null); setEditing(true); }}>Change book</button>
              <Confirm label="Take it out" question={`Take ${mine.title} out of this slot?`} yes="Take it out" onYes={() => backend.setChallengeBook(YEAR, id, null)} /></div></div></div>
        ) : <BookForm key={draft?.title ?? 'blank'} start={draft} clubBooks save="Add to my challenge" onSave={add} onCancel={editing ? close : undefined} />}
      </section>
      <h2>Books that fit</h2>
      <p className="muted">Read one of these? Tap it to put it in your slot.</p>
      <ul className="fits">{p.books.map((b) => (
        <li key={b.title}><button type="button" onClick={() => use(b)}><BookCover book={b} look /><strong>{b.title}</strong><span>{credit(b)}</span></button></li>))}</ul>
      <Credit />
    </div>
  );
}

/** Title, author and a choice of covers. `clubBooks` also offers the club's past reads, and `children` adds more fields. */
export function BookForm({ start, clubBooks = false, save, onSave, onCancel, children }: { start: Book | null; clubBooks?: boolean; save: string; onSave: (b: Book) => Promise<unknown>; onCancel?: () => void; children?: ReactNode }) {
  const { sessions } = useClub();
  const [title, setTitle] = useState(start?.title ?? '');
  const [author, setAuthor] = useState(start?.author ?? '');
  const [matches, setMatches] = useState<Book[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState(0); // -1 is the drawn cover
  const { busy, error, run } = useAction();
  const t = title.trim(), a = author.trim();

  useEffect(() => {
    setMatches(null); setFailed(false); setPick(0);
    if (!t || !a) return;
    let live = true;
    const wait = setTimeout(() => {
      const known = start && start.cover && start.title === t && start.author === a ? start : null;
      backend.findBooks(t, a).then((b) => { if (live) setMatches(known ? [known, ...b.filter((x) => x.cover !== known.cover)].slice(0, 6) : b); },
        () => { if (live) { setMatches(known ? [known] : []); setFailed(!known); } });
    }, 500); // once they stop typing
    return () => { live = false; clearTimeout(wait); };
  }, [t, a, start]);

  const club = (clubBooks && sessions?.filter((s, i) => sessions.findIndex((x) => x.book === s.book) === i)) || [];
  const chosen = matches?.[pick];
  const year = chosen?.year ?? matches?.[0]?.year ?? null;
  return (
    <form onSubmit={submit(() => run(() => onSave({ title: t, author: a, year, cover: chosen?.cover ?? null })))}>
      {club.length > 0 && <Field label="A book of the month">
        <select value={club.find((s) => s.book === title && s.author === author)?.id ?? ''} onChange={(e) => { const s = club.find((x) => x.id === e.target.value); setTitle(s?.book ?? ''); setAuthor(s?.author ?? ''); }}>
          <option value="">Not a club book</option>{club.map((s) => <option key={s.id} value={s.id}>{s.book}, {monthOf(s)}</option>)}</select></Field>}
      <Field label={club.length ? 'Or your own: book title' : 'Book title'}><input required maxLength={200} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Author"><input required maxLength={200} pattern=".*\S.*" value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
      {t && a && <fieldset><legend>Cover</legend>
        {!matches ? <p className="muted" role="status">Looking for the cover…</p> : <>
          <p className="muted" role="status">{failed ? 'The cover search isn’t answering, so we made you one.' : matches.length ? clubBooks ? 'Tap the one you read.' : 'Tap the one you mean.' : 'No cover found, so we made you one. Check the spelling to search again.'}</p>
          <div className="jackets">{matches.map((b, i) => <button key={b.cover} type="button" aria-pressed={pick === i} aria-label={`Cover ${i + 1}: ${b.title}, ${credit(b)}`} onClick={() => setPick(i)}><BookCover book={b} /></button>)}
            <button type="button" aria-pressed={pick === -1 || !matches.length} aria-label="Drawn cover" onClick={() => setPick(-1)}><Cover title={t} author={a} /></button></div></>}
      </fieldset>}
      {children}
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy || !!(t && a && !matches)}>{save}</button>{onCancel && <button type="button" className="quiet" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}
