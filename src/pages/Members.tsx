import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Profile } from '../backend/types';
import { Avatar, CAST, CAST_NAMES, Cover, Empty, Field, Loading, Problem, forgetAvatar, submit, toJpeg, useAction, useClub } from '../ui';

export function Members() {
  const { profiles, me } = useClub();
  if (!profiles) return <Loading />;
  const sorted = [...profiles].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const mine = profiles.find((p) => p.uid === me.uid);
  return (
    <div className="page">
      <h1>Members</h1>
      {mine && !mine.bio && !mine.genre && !mine.topBooks.length && <p className="note">Your profile is empty. <Link to="/me">Tell everyone what you like to read</Link>.</p>}
      <ul className="people">{sorted.map((p) => (
        <li key={p.uid}><Link to={`/members/${p.uid}`}><Avatar profile={p} size={72} /><div><strong>{p.displayName}{p.uid === me.uid && ' (you)'}</strong><span>{p.genre || `@${p.username}`}</span></div></Link></li>))}</ul>
    </div>
  );
}

export function MemberPage() {
  const { uid = '' } = useParams();
  const { byId, profiles, me } = useClub();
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
      {p.uid === me.uid && <div className="row"><Link className="button" to="/me">Edit my profile</Link><button className="quiet" onClick={() => backend.signOut()}>Sign out</button></div>}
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

function ProfileForm({ p }: { p: Profile }) {
  const nav = useNavigate();
  const [f, setF] = useState({ displayName: p.displayName, bio: p.bio, genre: p.genre, books: [0, 1, 2].map((i) => p.topBooks[i] ?? '') });
  const { busy, error, run, setError } = useAction();
  const [picked, setPicked] = useState(-1);
  const photo = (jpeg: string | null) => run(async () => { await backend.setAvatar(jpeg); forgetAvatar(p.uid); });
  return (
    <form className="page narrow" onSubmit={submit(() => run(async () => {
      await backend.saveProfile({ displayName: f.displayName.trim(), bio: f.bio.trim(), genre: f.genre.trim(), topBooks: f.books.map((b) => b.trim()).filter(Boolean) });
      nav(`/members/${p.uid}`);
    }))}>
      <h1>My profile</h1>
      <p className="muted">Only approved members can see this.</p>
      <div className="who"><Avatar profile={p} size={96} /><div className="row">
        <label className="button outline">Change photo<input className="sr" type="file" accept="image/*" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
          let jpeg: string; try { jpeg = await toJpeg(file, 400, 190000, true); } catch { return setError('That photo couldn’t be read. Try a JPEG or PNG.'); }
          if (await photo(jpeg)) setPicked(-1);
        }} /></label>
        <button type="button" className="quiet" onClick={async () => { if (await photo(null)) setPicked(-1); }}>Remove photo</button></div></div>
      <fieldset><legend>Or pick a character</legend><div className="cast">{CAST.map((src, i) => (
        <button key={src} type="button" aria-label={CAST_NAMES[i]} aria-pressed={picked === i} onClick={async (e) => {
          if (await photo(await toJpeg(e.currentTarget.querySelector('img')!, 320, 190000, true))) setPicked(i);
        }}><img src={src} alt="" width={320} height={320} /></button>))}</div></fieldset>
      <Field label="Name"><input required maxLength={60} pattern=".*\S.*" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
      <Field label="Short intro" hint={`${600 - f.bio.length} characters left`}><textarea rows={4} maxLength={600} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
      <Field label="Favorite genre"><input maxLength={60} list="genres" value={f.genre} onChange={(e) => setF({ ...f, genre: e.target.value })} /></Field>
      <datalist id="genres">{GENRES.map((g) => <option key={g} value={g} />)}</datalist>
      <fieldset><legend>Top 3 books</legend>{f.books.map((b, i) => <input key={i} aria-label={`Book ${i + 1}`} maxLength={150} value={b} onChange={(e) => setF({ ...f, books: f.books.map((x, k) => (k === i ? e.target.value : x)) })} />)}</fieldset>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>Save profile</button><button type="button" className="quiet" onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}
