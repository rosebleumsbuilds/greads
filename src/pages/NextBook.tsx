import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import backend from '#backend';
import type { Book, NextBook, Profile, Suggestion } from '../backend/types';
import { Author, Avatar, Confirm, Field, Loading, Problem, monthOf, useAction, useClub, useLive } from '../ui';
import { BookCover, BookForm, Credit, credit } from './Challenge';

const useNextBook = () => useLive<NextBook>((cb, err) => backend.watchNextBook(cb, err), []);
const plain = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

/** A line on the home page while someone is choosing, or has chosen, the next book. */
export function NextBookNews() {
  const { me, byId } = useClub();
  const { value } = useNextBook();
  if (!value?.pickerId) return null;
  const mine = value.pickerId === me.uid;
  const name = byId.get(value.pickerId)?.displayName ?? 'A former member';
  return (
    <section className="news" aria-label="Next book"><div>
      <Avatar profile={byId.get(value.pickerId)} size={52} />
      <p>{value.pick ? <>{mine ? 'You' : name} chose <strong>{value.pick.title}</strong> as the next book.</>
        : mine ? <strong>You were drawn! The next book is your choice.</strong> : <><strong>{name}</strong> is choosing the next book.</>}</p>
      <Link className="button" to="/next">{value.pick ? 'See the choice' : mine ? 'Choose a book' : 'Vote on the suggestions'}</Link>
    </div></section>
  );
}

export function NextBookPage() {
  const { me, byId, isLeader } = useClub();
  const next = useNextBook();
  const list = useLive<Suggestion[]>((cb, err) => backend.watchSuggestions(cb, err), []);
  const [adding, setAdding] = useState(false);
  const votes = (s: Suggestion) => Object.keys(s.votes).filter((u) => byId.has(u)); // only people still in the club
  const books = list.value && [...list.value].sort((a, b) => votes(b).length - votes(a).length || a.createdAt - b.createdAt);
  const choosing = next.value?.pickerId === me.uid;

  const suggest = async (b: Book, note: string) => {
    if (list.value?.some((s) => plain(s.title) === plain(b.title))) throw Object.assign(new Error(ALREADY), { code: 'functions/already-exists' });
    await backend.suggestBook(b, note);
    setAdding(false);
  };
  return (
    <div className="page narrow">
      <h1>Next book</h1>
      <p className="lead">Suggest a book and vote for every one you’d like to read. One member, drawn at random, sees the votes and makes the final choice.</p>
      <Problem>{next.error}</Problem>
      {next.value ? <Draw next={next.value} /> : !next.error && <Loading />}
      <div className="title-row suggestions-head"><h2>Suggestions</h2>{!adding && <button type="button" onClick={() => setAdding(true)}>Suggest a book</button>}</div>
      {adding && <Suggest onSave={suggest} onCancel={() => setAdding(false)} />}
      <Problem>{list.error}</Problem>
      {!books && !list.error && <Loading />}
      {books?.length === 0 && !adding && <p className="muted">Nothing here yet. Be the first to suggest a book.</p>}
      <ul className="suggestions">{books?.map((s) => <Row key={s.id} s={s} voters={votes(s)} choosing={choosing} chosen={next.value?.pick?.id === s.id} canDelete={isLeader || s.suggestedBy === me.uid} />)}</ul>
      {!!books?.length && <Credit />}
    </div>
  );
}

const ALREADY = 'That book is already on the list. Vote for it below instead.';

function Suggest({ onSave, onCancel }: { onSave: (b: Book, note: string) => Promise<void>; onCancel: () => void }) {
  const [note, setNote] = useState('');
  return (
    <div className="panel">
      <BookForm start={null} save="Add to the list" onSave={(b) => onSave(b, note.trim())} onCancel={onCancel}>
        <Field label="Why this one? (optional)"><textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </BookForm>
    </div>
  );
}

function Row({ s, voters, choosing, chosen, canDelete }: { s: Suggestion; voters: string[]; choosing: boolean; chosen: boolean; canDelete: boolean }) {
  const { me, byId } = useClub();
  const { busy, error, run } = useAction();
  const voted = !!s.votes[me.uid];
  const names = voters.map((u) => (u === me.uid ? 'You' : byId.get(u)!.displayName));
  return (
    <li>
      <div className="slot"><BookCover book={s} /></div>
      <div>
        <h3>{s.title}</h3>
        <p className="muted">{credit(s)}</p>
        {s.note && <p>“{s.note}”</p>}
        <p className="by">Suggested by <Author uid={s.suggestedBy} /></p>
        <div className="row">
          <button type="button" className="chip" aria-pressed={voted} disabled={busy} onClick={() => run(() => backend.vote(s.id, !voted))}>{voted ? '✓ You voted' : 'Vote'}</button>
          <span>{voters.length} vote{voters.length === 1 ? '' : 's'}</span>
        </div>
        {names.length > 0 && <small>{names.join(', ')}</small>}
        {(choosing || canDelete) && <div className="row">
          {choosing && (chosen ? <strong>Your choice</strong> : <button type="button" disabled={busy} onClick={() => run(() => backend.pickNextBook(s.id))}>Choose this book</button>)}
          {canDelete && <Confirm label="Remove" question={`Take ${s.title} and its votes off the list?`} yes="Remove it" onYes={() => backend.deleteSuggestion(s.id)} />}
        </div>}
        <Problem>{error}</Problem>
      </div>
    </li>
  );
}

/** Who is choosing, what they chose, and the leader's randomizer. */
function Draw({ next }: { next: NextBook }) {
  const { me, isLeader, byId } = useClub();
  const [shuffling, setShuffling] = useState<Profile | null>(null);
  const { pickerId, pick } = next;
  const picker = pickerId ? byId.get(pickerId) : undefined;
  const mine = pickerId === me.uid;
  const name = picker?.displayName ?? 'A former member';
  return (
    <section className="panel draw" aria-label="The draw">
      {shuffling ? <div className="drawn"><Avatar profile={shuffling} size={84} /><div><p>Drawing a name…</p><h2 aria-hidden="true">{shuffling.displayName}</h2></div></div>
        : <div role="status">
          {!pickerId ? <><h2>Nobody has been drawn yet</h2><p>{isLeader ? 'When it’s time to choose, draw a member here.' : 'The leader draws a member when it’s time to choose. Until then, keep the suggestions coming.'}</p></>
            : pick ? <div className="drawn"><div className="slot"><BookCover book={pick} /></div><div><p>{mine ? 'You' : name} chose</p><h2>{pick.title}</h2><p>{credit(pick)}</p>
              {mine && <p>You can change your choice until the session is added.</p>}</div></div>
              : <div className="drawn"><Avatar profile={picker} size={84} /><div><h2>{mine ? 'You were drawn!' : name}</h2>
                <p>{mine ? 'The next book is your choice. Pick one from the list below, or suggest your own first and then choose it.' : 'was drawn to choose the next book. Your votes help them decide.'}</p></div></div>}
        </div>}
      {isLeader && <>
        {pick && !shuffling && <Link className="button" to="/sessions/new" state={{ book: pick.title, author: pick.author, selectedBy: picker?.displayName ?? '', selectedById: picker?.uid ?? null }}>Add its session</Link>}
        <Randomizer next={next} show={setShuffling} busy={!!shuffling} />
      </>}
    </section>
  );
}

function Randomizer({ next, show, busy }: { next: NextBook; show: (p: Profile | null) => void; busy: boolean }) {
  const { profiles, sessions, byId } = useClub();
  const { error, run } = useAction();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);
  const everyone = [...(profiles ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName));
  // Whoever was just drawn sits out a redraw unless the leader ticks them again.
  const isIn = (p: Profile) => ticked[p.uid] ?? p.uid !== next.pickerId;
  const names = everyone.filter(isIn);
  const lastPick = (p: Profile) => sessions?.find((s) => s.selectedBy.trim().toLowerCase() === p.displayName.trim().toLowerCase());

  const draw = async () => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = Math.floor(Math.random() * names.length);
    show(names[i]);
    if (!still) timer.current = setInterval(() => show(names[++i % names.length]), 110);
    await run(() => Promise.all([backend.drawPicker(names.map((p) => p.uid)), new Promise((r) => setTimeout(r, still ? 0 : 1800))]));
    clearInterval(timer.current);
    setTicked({}); show(null);
  };
  return (
    <div className="randomizer">
      <details>
        <summary>{names.length} of {everyone.length} members in the draw</summary>
        <p className="muted">Untick anyone who is away or chose recently.</p>
        <ul>{everyone.map((p) => { const s = lastPick(p); return (
          <li key={p.uid}><label><input type="checkbox" checked={isIn(p)} disabled={busy} onChange={(e) => setTicked({ ...ticked, [p.uid]: e.target.checked })} /><span>{p.displayName}{s && <small>Chose {s.book}, {monthOf(s)}</small>}</span></label></li>); })}</ul>
      </details>
      {busy || !names.length ? <button type="button" disabled>{busy ? 'Drawing…' : 'Draw a member'}</button>
        : !next.pickerId ? <button type="button" onClick={() => void draw()}>Draw a member</button>
          : <Confirm label="Draw again" question={`Draw someone else? They replace ${byId.get(next.pickerId)?.displayName ?? 'the last person'}${next.pick ? ', and the book already chosen is cleared' : ''}.`} yes="Draw again" onYes={async () => { void draw(); }} />}
      <Problem>{error}</Problem>
    </div>
  );
}
