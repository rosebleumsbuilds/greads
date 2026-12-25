import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Session, SessionEdit, SessionSync } from '../backend/types';
import { Confirm, Cover, Empty, Field, Loading, Problem, dateOf, monthOf, shortDate, submit, timeOf, toJpeg, useAction, useClub, useLive } from '../ui';
import { PlacePicker } from './MapPage';

const directions = (s: Session) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: s.lat != null && s.address === '' ? `${s.lat},${s.lng}` : `${s.venue} ${s.address}` })}`;

export function Sessions() {
  const { sessions, isLeader } = useClub();
  if (!sessions) return <Loading />;
  const upcoming = sessions.filter((s) => s.endsAt >= Date.now()).reverse();
  const past = sessions.filter((s) => s.endsAt < Date.now());
  const [next, ...later] = upcoming;
  return (
    <>
      <section className="hero">
        {next ? (
          <div className="hero-in">
            <Link to={`/sessions/${next.id}`} aria-label={`Details for ${next.book}`}><Cover title={next.book} author={next.author} size="l" /></Link>
            <div>
              <p className="when">Next up, {shortDate(next)}</p>
              <h1>{next.book}</h1>
              {next.author && <p>by {next.author}</p>}
              <p>{timeOf(next)}<br />{next.venue}{next.selectedBy && <><br />Selected by {next.selectedBy}</>}</p>
              <Link className="button" to={`/sessions/${next.id}`}>See details</Link>
            </div>
          </div>
        ) : (
          <div className="hero-in"><div><h1>No session planned yet</h1><p>{isLeader ? 'Add the next book, date and cafe, and everyone gets an invite.' : 'The next book will show up here, and in your calendar.'}</p></div></div>
        )}
      </section>
      <div className="page">
        {isLeader && <Link className="button" to="/sessions/new">Add a session</Link>}
        {later.length > 0 && <><h2>Later</h2><SessionList items={later} /></>}
        <h2>Books we’ve read</h2>
        {past.length ? <SessionList items={past} /> : <p className="muted">Finished sessions are kept here and on the map.</p>}
      </div>
    </>
  );
}

const SessionList = ({ items }: { items: Session[] }) => (
  <ul className="shelf">
    {items.map((s) => (
      <li key={s.id}><Link to={`/sessions/${s.id}`}><Cover title={s.book} author={s.author} /><strong>{monthOf(s)}</strong><span>{s.venue}</span></Link></li>
    ))}
  </ul>
);

export function Photos({ id, book }: { id: string; book: string }) {
  const [photos, setPhotos] = useState<(string | null)[] | null>(null);
  useEffect(() => { let live = true; setPhotos(null); backend.getPhotos(id).then((p) => live && setPhotos(p), () => live && setPhotos([])); return () => { live = false; }; }, [id]);
  const shown = photos?.filter((p): p is string => !!p) ?? [];
  if (!shown.length) return null;
  return <div className="photos" tabIndex={0} role="group" aria-label="Session photos">{shown.map((p, i) => <img key={i} src={p} alt={`Photo ${i + 1} from the ${book} session`} />)}</div>;
}

export function SessionPage() {
  const { id = '' } = useParams();
  const { sessions, isLeader } = useClub();
  const nav = useNavigate();
  const s = sessions?.find((x) => x.id === id);
  if (!sessions) return <Loading />;
  if (!s) return <div className="page"><Empty title="This session isn’t here"><Link to="/">All sessions</Link></Empty></div>;
  return (
    <div className="page narrow">
      <div className="book-head"><Cover title={s.book} author={s.author} /><div><p className="when">{monthOf(s)}</p><h1>{s.book}</h1>{s.author && <p>by {s.author}</p>}{s.selectedBy && <p>Selected by {s.selectedBy}</p>}</div></div>
      <dl className="facts">
        <dt>Date</dt><dd>{dateOf(s)}</dd>
        <dt>Time</dt><dd>{timeOf(s)}</dd>
        <dt>Venue</dt><dd>{s.venue}{s.address && <><br />{s.address}</>}<br /><a href={directions(s)} target="_blank" rel="noreferrer">Open in Google Maps</a></dd>
        {s.details && <><dt>Details</dt><dd className="prose">{s.details}</dd></>}
      </dl>
      <Photos id={s.id} book={s.book} />
      {isLeader && <>
        <Invites id={s.id} />
        <div className="row">
          <Link className="button" to={`/sessions/${s.id}/edit`}>Edit session</Link>
          <Confirm label="Delete session" question={s.endsAt > Date.now() ? 'Delete this session? Everyone invited gets a cancellation.' : 'Delete this session and its photos? This can’t be undone.'} yes="Delete session"
            onYes={async () => { await backend.deleteSession(s.id); nav('/'); }} />
        </div>
      </>}
    </div>
  );
}

function Invites({ id }: { id: string }) {
  const { value } = useLive<Record<string, SessionSync>>((cb, err) => backend.watchSync(cb, err), []);
  const { busy, error, run } = useAction();
  const sync = value?.[id];
  if (!sync?.calendar || sync.calendar === 'past') return null;
  return (
    <div className="note">
      {sync.calendar === 'sent' && <p>Google Calendar invites sent to {sync.invited} member{sync.invited === 1 ? '' : 's'}. Edits here update them.</p>}
      {sync.calendar === 'not_connected' && <p>No invites sent yet. <Link to="/admin">Connect Google Calendar</Link> and they go out by themselves.</p>}
      {sync.calendar === 'failed' && <><p>Invites couldn’t be sent. Google said: {sync.error}</p><button className="outline" disabled={busy} onClick={() => run(() => backend.resendInvites(id))}>Try again</button></>}
      <Problem>{error}</Problem>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const toLocal = (ms: number) => { const d = new Date(ms); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };

export function SessionForm() {
  const { id } = useParams();
  const { sessions } = useClub();
  const s = id ? sessions?.find((x) => x.id === id) : undefined;
  if (id && !sessions) return <Loading />;
  if (id && !s) return <div className="page"><Empty title="This session isn’t here"><Link to="/">All sessions</Link></Empty></div>;
  return <Editor key={id ?? 'new'} session={s} />;
}

function Editor({ session }: { session?: Session }) {
  const nav = useNavigate();
  const { profiles } = useClub();
  const from = session && toLocal(session.startsAt);
  const [f, setF] = useState({
    book: session?.book ?? '', author: session?.author ?? '', selectedBy: session?.selectedBy ?? '',
    date: from?.date ?? '', start: from?.time ?? '15:00', end: session ? toLocal(session.endsAt).time : '17:00',
    venue: session?.venue ?? '', address: session?.address ?? '', lat: session?.lat ?? null, lng: session?.lng ?? null, details: session?.details ?? '',
  });
  const [photos, setPhotos] = useState<(string | null)[]>([null, null, null]);
  const saved = useRef<(string | null)[]>([null, null, null]);
  const [photosReady, setPhotosReady] = useState(!session);
  const savedId = useRef(session?.id ?? null);
  const { busy, error, run, setError } = useAction();
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const text = (key: 'book' | 'author' | 'selectedBy' | 'venue' | 'address' | 'details') => ({ value: f[key], onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) });

  useEffect(() => {
    if (!session) return;
    backend.getPhotos(session.id).then((p) => { saved.current = p; setPhotos(p); setPhotosReady(true); }, () => setError('The photos couldn’t be loaded. Reload the page before changing them.'));
    // Only when the form opens: live updates must not overwrite what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => run(async () => {
    const startsAt = new Date(`${f.date}T${f.start}`).getTime();
    let endsAt = new Date(`${f.date}T${f.end}`).getTime();
    if (endsAt <= startsAt) endsAt += 864e5; // ends after midnight
    const edit: SessionEdit = {
      book: f.book.trim(), author: f.author.trim(), selectedBy: f.selectedBy.trim(), startsAt, endsAt,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      venue: f.venue.trim(), address: f.address.trim(), lat: f.lat, lng: f.lng, details: f.details.trim(),
    };
    savedId.current = await backend.saveSession(savedId.current, edit); // a retry after a failed photo updates the same session
    if (photosReady) for (const slot of [0, 1, 2]) if (photos[slot] !== saved.current[slot]) { await backend.setPhoto(savedId.current, slot, photos[slot]); saved.current[slot] = photos[slot]; }
    nav(`/sessions/${savedId.current}`);
  });

  return (
    <form className="page narrow" onSubmit={submit(save)}>
      <h1>{session ? 'Edit session' : 'Add a session'}</h1>
      <p className="muted">Upcoming sessions are sent to every member’s calendar. Past ones go straight on the map without emailing anyone.</p>
      <Field label="Book"><input required maxLength={200} {...text('book')} /></Field>
      <Field label="Author"><input maxLength={200} {...text('author')} /></Field>
      <Field label="Selected by"><input maxLength={100} list="members" {...text('selectedBy')} /></Field>
      <datalist id="members">{profiles?.map((p) => <option key={p.uid} value={p.displayName} />)}</datalist>
      <div className="three">
        <Field label="Date"><input required type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Starts"><input required type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="Ends"><input required type="time" value={f.end} onChange={(e) => set({ end: e.target.value })} /></Field>
      </div>
      <PlacePicker at={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null} onPick={set} />
      <Field label="Venue"><input required maxLength={200} {...text('venue')} /></Field>
      <Field label="Address"><input maxLength={400} {...text('address')} /></Field>
      <Field label="Details" hint="What to read, what to bring, anything else"><textarea rows={4} maxLength={3000} {...text('details')} /></Field>
      <fieldset disabled={!photosReady}>
        <legend>Photos, up to 3</legend>
        <div className="slots">{photos.map((p, i) => (
          <div key={i} className="slot">
            {p ? <><img src={p} alt={`Photo ${i + 1}`} /><button type="button" className="quiet" onClick={() => setPhotos((v) => v.map((x, k) => (k === i ? null : x)))}>Remove</button></>
              : <label className="pick">Add photo<input type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files?.[0]; if (!file) return; setError(null);
                try { const jpeg = await toJpeg(file, 1400, 690000); setPhotos((v) => v.map((x, k) => (k === i ? jpeg : x))); }
                catch { setError('That photo couldn’t be read. Try a JPEG or PNG.'); }
              }} /></label>}
          </div>))}</div>
      </fieldset>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>{busy ? 'Saving…' : 'Save session'}</button><button type="button" className="quiet" onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}
