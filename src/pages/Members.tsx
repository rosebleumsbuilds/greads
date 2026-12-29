import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Profile } from '../backend/types';
import { CHARACTERS } from '../characters';
import { USERNAME } from '../join';
import { Avatar, Cover, Empty, Field, Loading, Problem, TabTitle, forgetAvatar, submit, toJpeg, useAction, useClub } from '../ui';

export function Members() {
  const { profiles, me } = useClub();
  if (!profiles) return <Loading />;
  const sorted = [...profiles].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const mine = profiles.find((p) => p.uid === me.uid);
  return (
    <div className="page">
      <TabTitle tab="members" />
      {mine && !mine.bio && !mine.genre && !mine.topBooks.length && <p className="note">Your profile is empty. <Link to="/me">Tell everyone what you like to read</Link>.</p>}
      <ul className="people">{sorted.map((p) => (
        <li key={p.uid}><Link to={`/members/${p.uid}`}><Avatar profile={p} size={72} /><div><strong>{p.displayName}{p.uid === me.uid && ' (you)'}</strong><span>{p.genre || `@${p.username}`}</span></div></Link></li>))}</ul>
    </div>
  );
}

export function MemberPage() {
  const { uid = '' } = useParams();
  const { byId, profiles, me, isLeader } = useClub();
  const p = byId.get(uid);
  if (!profiles) return <Loading />;
  if (!p) return <div className="page"><Empty title="This person isn’t a member"><Link to="/members">All members</Link></Empty></div>;
  return (
    <div className="page narrow">
      <Link to="/members" className="back">All members</Link>
      <div className="who"><Avatar profile={p} size={112} /><div><h1>{p.displayName}</h1><p>@{p.username}</p></div></div>
      {p.bio ? <p className="prose lead">{p.bio}</p> : <p className="muted">{p.uid === me.uid ? 'You haven’t' : `${p.displayName} hasn’t`} written an intro yet.</p>}
      {p.genre && <><h2>Favorite genre</h2><p>{p.genre}</p></>}
      {p.topBooks.length > 0 && <><h2>Top {p.topBooks.length === 1 ? 'book' : `${p.topBooks.length} books`}</h2><ol className="top3">{p.topBooks.map((b, i) => <li key={i}><Cover title={b} /></li>)}</ol><p className="sr">{p.topBooks.join(', ')}</p></>}
      {p.uid === me.uid && <div className="row"><Link className="button" to="/me">Edit my profile</Link><button className="quiet" onClick={() => backend.signOut()}>Sign out</button>{!isLeader && <Link to="/leave">Leave the club</Link>}</div>}
    </div>
  );
}

export function EditProfile() {
  const { byId, me, profiles } = useClub();
  const p = byId.get(me.uid);
  if (!profiles || !p) return <Loading />;
  return <ProfileForm p={p} />;
}

const GENRES = ['Biography', 'Classics', 'Essays', 'Fantasy', 'Graphic novels', 'Historical fiction', 'Horror', 'Literary fiction', 'Memoir', 'Mystery', 'Nonfiction', 'Poetry', 'Romance', 'Science fiction', 'Thriller', 'Young adult'];

/** A real menu, because suggestions under a text box don't open in every phone app. Keeps a genre someone typed in before it was a menu. */
export const GenreSelect = ({ value, onChange, required }: { value: string; onChange: (genre: string) => void; required?: boolean }) => (
  <select required={required} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{required ? 'Choose one' : 'None chosen'}</option>
    {value && !GENRES.includes(value) && <option>{value}</option>}
    {GENRES.map((g) => <option key={g}>{g}</option>)}
  </select>
);

function ProfileForm({ p }: { p: Profile }) {
  const nav = useNavigate();
  const [f, setF] = useState({ displayName: p.displayName, username: p.username, bio: p.bio, genre: p.genre, books: [0, 1, 2].map((i) => p.topBooks[i] ?? '') });
  const { busy, error, run, setError } = useAction();
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const characters = useRef<HTMLElement>(null);
  const photo = (jpeg: string | null) => run(async () => { await backend.setAvatar(jpeg); forgetAvatar(p.uid); });
  const pick = (c: { id: string; name: string; src: string }) => run(async () => {
    const img = new Image(); img.src = c.src; await img.decode();
    await backend.setAvatar(await toJpeg(img, 320, 190000, true)); forgetAvatar(p.uid); setPicked(c);
  });
  return (
    <form className="page narrow" onSubmit={submit(() => run(async () => {
      if (f.username !== p.username) await backend.changeUsername(f.username); // first, because it can be taken
      await backend.saveProfile({ displayName: f.displayName.trim(), bio: f.bio.trim(), genre: f.genre.trim(), topBooks: f.books.map((b) => b.trim()).filter(Boolean) });
      nav(`/members/${p.uid}`);
    }))}>
      <h1>My profile</h1>
      <p className="muted">Only approved members can see this.</p>
      <div className="who"><Avatar profile={p} size={96} /><div className="row">
        <label className="button outline">Change photo<input className="sr" type="file" accept="image/*" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
          let jpeg: string; try { jpeg = await toJpeg(file, 400, 190000, true); } catch { return setError('That photo couldn’t be read. Try a JPEG or PNG.'); }
          if (await photo(jpeg)) setPicked(null);
        }} /></label>
        <button type="button" className="outline" onClick={() => { characters.current?.scrollIntoView(); characters.current?.focus({ preventScroll: true }); }}>Choose a character</button>
        <button type="button" className="quiet" onClick={async () => { if (await photo(null)) setPicked(null); }}>Remove photo</button></div></div>
      <Field label="Name"><input required maxLength={60} pattern=".*\S.*" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
      <Field label="Username" hint={`You can sign in with this. ${USERNAME.hint}`}>
        {/* One chosen under older rules can stay until it's changed. */}
        <input required pattern={f.username === p.username ? undefined : USERNAME.pattern} title={USERNAME.hint} autoCapitalize="none" autoComplete="off" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.trim() })} />
      </Field>
      <Field label="Short intro" hint={`${600 - f.bio.length} characters left`}><textarea rows={4} maxLength={600} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
      <Field label="Favorite genre"><GenreSelect value={f.genre} onChange={(genre) => setF({ ...f, genre })} /></Field>
      <fieldset><legend>Top 3 books</legend>{f.books.map((b, i) => <input key={i} aria-label={`Book ${i + 1}`} maxLength={150} value={b} onChange={(e) => setF({ ...f, books: f.books.map((x, k) => (k === i ? e.target.value : x)) })} />)}</fieldset>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>Save profile</button><button type="button" className="quiet" onClick={() => nav(-1)}>Cancel</button></div>
      <section className="characters" ref={characters} tabIndex={-1} aria-labelledby="characters">
        <h2 id="characters">Choose a character</h2>
        <p className="muted">Tap one to make it your profile picture. It saves right away.</p>
        <div className="genres">{CHARACTERS.map(({ genre, list }) => (
          <fieldset key={genre}><legend>{genre}</legend><div className="cast">{list.map((c) => (
            <button key={c.id} type="button" aria-pressed={picked?.id === c.id} onClick={() => pick(c)}><img src={c.src} alt="" width={320} height={320} loading="lazy" /><span>{c.name}</span></button>))}</div></fieldset>))}</div>
        <p className="chosen" role="status">{error || (picked && `Your picture is now the ${picked.name}.`)}</p>
      </section>
    </form>
  );
}
