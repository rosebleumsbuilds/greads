import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Book, CalendarSettings, Photo, Session, SessionEdit, SessionSync } from '../backend/types';
import { GONE, Confirm, Empty, Field, Loading, Problem, dateOf, monthOf, shortDate, submit, timeOf, toJpeg, useAction, useClub, useLive } from '../ui';
import bar from '../assets/cafe/counter.webp';
import heroes from '../assets/cafe/heroes.webp';
import lamp from '../assets/cafe/lamp.webp';
import logoTable from '../assets/cafe/logo.webp';
import romance from '../assets/cafe/romance.webp';
import sofa from '../assets/cafe/sofa.webp';
import villains from '../assets/cafe/villains.webp';
import { Reviews, SessionCover } from './Bookshelf';
import { CoverPicker, Credit, useCovers } from './Challenge';
import { PlacePicker } from './MapPage';
import { MemberPicker, memberFor } from './MemberPicker';
import { GuideLink } from './Guide';
import { NextBookNews } from './NextBook';
import { Progress } from './Progress';

export const directions = (s: Pick<Session, 'venue' | 'address' | 'lat' | 'lng'>) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: s.lat != null && s.address === '' ? `${s.lat},${s.lng}` : `${s.venue} ${s.address}` })}`;

export function Sessions() {
  const { sessions, isLeader } = useClub();
  if (!sessions) return <Loading />;
  const upcoming = sessions.filter((s) => s.endsAt >= Date.now()).reverse();
  const [next, ...later] = upcoming;
  return (
    <>
      <section className="hero cafe">
        <img className="lamp" src={lamp} alt="" width={208} height={480} /><img className="lamp" src={lamp} alt="" width={208} height={480} />
        {next ? (
          <div className="hero-in">
            <Link to={`/sessions/${next.id}`} aria-label={`Details for ${next.book}`}><SessionCover s={next} size="l" /></Link>
            <div className="marquee">
              <p className="when">Next up, {shortDate(next)}</p>
              <h1>{next.book}</h1>
              {next.author && <p>by {next.author}</p>}
              <p>{timeOf(next)}<br />{next.venue}{next.selectedBy && <><br />Selected by {next.selectedBy}</>}</p>
              <Link className="button" to={`/sessions/${next.id}`}>See details</Link>
            </div>
          </div>
        ) : (
          <div className="hero-in"><div className="marquee"><h1>No session planned yet</h1><p>{isLeader ? 'Add the next book, date and cafe, and everyone gets an invite.' : 'The next book will show up here, and in your calendar.'}</p></div></div>
        )}
        <div className="scene">
          <img className="bar" src={bar} alt="The GReads cafe, where the genre characters read and talk over coffee" width={1380} height={644} />
          <img src={logoTable} alt="" width={680} height={620} /><img src={romance} alt="" width={680} height={620} />
        </div>
      </section>
      <NextBookNews />
      {next && <Progress key={next.id} session={next} />}
      <div className="couch floor"><img src={sofa} alt="" width={1340} height={640} loading="lazy" /></div>
      <div className="cafe back-room">
        {(isLeader || later.length > 0) && <div className="page">
          {isLeader && <Link className="button" to="/sessions/new">Add a session</Link>}
          {later.length > 0 && <><h2>Later</h2><SessionList items={later} /></>}
        </div>}
        <div className="tables"><img src={heroes} alt="" width={700} height={630} loading="lazy" /><img src={villains} alt="" width={700} height={630} loading="lazy" /></div>
      </div>
    </>
  );
}

const SessionList = ({ items }: { items: Session[] }) => (
  <ul className="shelf">
    {items.map((s) => (
      <li key={s.id}><Link to={`/sessions/${s.id}`}><div className="stand"><SessionCover s={s} /></div><strong><span className="sr">{s.book}, </span>{monthOf(s)}</strong><span>{s.venue}</span></Link></li>
    ))}
  </ul>
);

const loaded = new Map<string, Promise<string | null>>();
export const forgetPhotos = () => loaded.clear();

/** Fetches the photo only when it is about to be seen. Draws nothing if it was removed from Drive. */
function PhotoImage({ sessionId, photo, alt }: { sessionId: string; photo: Photo; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null | undefined>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      if (!loaded.has(photo.id)) loaded.set(photo.id, backend.getPhoto(sessionId, photo.id));
      loaded.get(photo.id)!.then((v) => live && setSrc(v), () => { loaded.delete(photo.id); if (live) setFailed(true); });
    }, { rootMargin: '300px' });
    seen.observe(box.current!);
    return () => { live = false; seen.disconnect(); };
  }, [sessionId, photo.id]);
  if (src) return <img src={src} alt={alt} />;
  return <div ref={box} className="photo-wait" hidden={src === null}>{failed ? 'This photo couldn’t load' : ''}</div>;
}

const usePhotos = (id: string) => useLive<Photo[]>((cb, err) => backend.watchPhotos(id, cb, err), [id]);

/** The first three, for the map. */
export function PhotoStrip({ id, book }: { id: string; book: string }) {
  const { value } = usePhotos(id);
  if (!value?.length) return null;
  return <div className="photos" tabIndex={0} role="group" aria-label="Session photos">{value.slice(0, 3).map((p, i) => <PhotoImage key={p.id} sessionId={id} photo={p} alt={`Photo ${i + 1} from the ${book} session`} />)}</div>;
}

function Album({ s }: { s: Session }) {
  const { byId, isLeader } = useClub();
  const { value, error: loadError } = usePhotos(s.id);
  const google = useLive<CalendarSettings>((cb, err) => backend.watchCalendar(cb, err), []);
  const { error, run, setError } = useAction();
  const [progress, setProgress] = useState<string | null>(null);
  if (s.startsAt > Date.now()) return null;

  const add = async (files: File[]) => {
    setError(null);
    const unreadable: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : 'Adding…');
      let jpeg: string;
      try { jpeg = await toJpeg(file, 2000, 3_000_000); } catch { unreadable.push(file.name); continue; }
      if (!await run(() => backend.addPhoto(s.id, jpeg))) return setProgress(null);
    }
    setProgress(null);
    if (unreadable.length) setError(`Couldn’t read ${unreadable.join(', ')}. Try a JPEG or PNG.`);
  };
  return (
    <section>
      <div className="title-row"><h2>Photos</h2>
        {google.value?.photos && <label className={`button outline${progress ? ' busy' : ''}`}>{progress ?? 'Add photos'}<input className="sr" type="file" accept="image/*" multiple disabled={!!progress}
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void add(files); }} /></label>}</div>
      {google.value && !google.value.photos && <p className="note">{isLeader ? <><Link to="/admin">Connect Google Drive</Link> so members can add photos.</> : 'Photos are off until the leader connects Google Drive.'}</p>}
      <Problem>{error ?? loadError}</Problem>
      {value?.length === 0 && google.value?.photos && <p className="muted">No photos yet. Any member can add some.</p>}
      <ul className="album">{value?.map((p, i) => (
        <li key={p.id}><PhotoImage sessionId={s.id} photo={p} alt={`Photo ${i + 1} from the ${s.book} session`} />
          <div><small>{byId.get(p.authorId)?.displayName ?? GONE}</small>
            {isLeader && <Confirm label="Remove" question="Remove this photo? It goes to the bin in your Google Drive." yes="Remove photo" onYes={() => backend.deletePhoto(s.id, p.id)} />}</div></li>))}</ul>
      {google.value?.photos && <small>Photos can’t be changed or deleted once added. Ask the leader to take one down.</small>}
    </section>
  );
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
      <div className="book-head"><SessionCover s={s} size="m" /><div><p className="when">{monthOf(s)}</p><h1>{s.book}</h1>{s.author && <p>by {s.author}</p>}{s.selectedBy && <p>Selected by {s.selectedBy}</p>}</div></div>
      <dl className="facts">
        <dt>Date</dt><dd>{dateOf(s)}</dd>
        <dt>Time</dt><dd>{timeOf(s)}</dd>
        <dt>Venue</dt><dd>{s.venue}{s.address && <><br />{s.address}</>}<br /><a href={directions(s)} target="_blank" rel="noreferrer">Open in Google Maps</a></dd>
        {s.details && <><dt>Details</dt><dd className="prose">{s.details}</dd></>}
      </dl>
      <GuideLink sessionId={s.id} />
      <Reviews key={s.id} session={s} />
      <Album s={s} />
      <Credit />
      {isLeader && <>
        <Invites id={s.id} />
        <div className="row">
          <Link className="button" to={`/sessions/${s.id}/edit`}>Edit session</Link>
          <Confirm label="Delete session" question={s.endsAt > Date.now() ? 'Delete this session? Everyone invited gets a cancellation.' : 'Delete this session? This can’t be undone. Its ratings and reviews go too, but its photos stay in your Google Drive.'} yes="Delete session"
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
      {sync.calendar === 'not_connected' && <p>No invites sent yet. <Link to="/admin">Connect Google</Link> and they go out by themselves.</p>}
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
  const { state } = useLocation();
  const start: Partial<Session> | null = session ?? state; // the Next book page passes the chosen book along, and the map a cafe from the wishlist
  const from = session && toLocal(session.startsAt);
  const [f, setF] = useState({
    book: start?.book ?? '', author: start?.author ?? '', selectedBy: start?.selectedBy ?? '',
    date: from?.date ?? '', start: from?.time ?? '15:00', end: session ? toLocal(session.endsAt).time : '17:00',
    venue: start?.venue ?? '', address: start?.address ?? '', city: start?.city ?? '', lat: start?.lat ?? null, lng: start?.lng ?? null, details: session?.details ?? '',
  });
  const [known] = useState<Book | null>(() => (start?.book && start.cover !== undefined ? { title: start.book, author: start.author ?? '', year: null, cover: start.cover } : null));
  const covers = useCovers(f.book.trim(), f.author.trim(), known, true);
  const { busy, error, run } = useAction();
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const text = (key: 'book' | 'author' | 'venue' | 'address' | 'city' | 'details') => ({ value: f[key], onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) });

  // The name stays free text, but whoever it belongs to gets to run the book's meeting guide.
  const [picked, setPicked] = useState<string | null>(start?.selectedById ?? null); // chosen from the list, or saved before
  const typed = memberFor(f.selectedBy, profiles ?? []);
  const picker = picked ?? typed?.uid ?? null;
  const selectedBy = !picked && typed ? typed.displayName : f.selectedBy.trim(); // an @username is saved as the member's name
  const pickerHint = picker ? `${selectedBy} can put together this book’s meeting guide.`
    : f.selectedBy.trim().startsWith('@') ? 'No member has this username, so only leaders can edit this book’s meeting guide.'
    : profiles?.some((p) => p.displayName.trim().toLowerCase() === f.selectedBy.trim().toLowerCase()) ? 'More than one member has this name. Choose the right one from the list, so they can put together its meeting guide.'
    : f.selectedBy.trim() ? 'No member has this name, so only leaders can edit this book’s meeting guide.'
      : 'Choose the member who picked the book, so they can put together its meeting guide.';

  const save = () => run(async () => {
    const startsAt = new Date(`${f.date}T${f.start}`).getTime();
    let endsAt = new Date(`${f.date}T${f.end}`).getTime();
    if (endsAt <= startsAt) endsAt += 864e5; // ends after midnight
    // Left out when there is nothing to save, so the app keeps looking for a cover.
    const sameBook = known?.title === f.book.trim() && known.author === f.author.trim();
    const cover = covers.pick === -1 ? null : covers.chosen ? covers.chosen.cover : sameBook ? known.cover : undefined;
    const edit: SessionEdit = {
      book: f.book.trim(), author: f.author.trim(), selectedBy, selectedById: picker, startsAt, endsAt,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      venue: f.venue.trim(), address: f.address.trim(), city: f.city.trim(), lat: f.lat, lng: f.lng, details: f.details.trim(), ...(cover !== undefined && { cover }),
    };
    nav(`/sessions/${await backend.saveSession(session?.id ?? null, edit)}`);
  });

  return (
    <form className="page narrow" onSubmit={submit(save)}>
      <h1>{session ? 'Edit session' : 'Add a session'}</h1>
      <p className="muted">Upcoming sessions are sent to every member’s calendar. Past ones go straight on the map without emailing anyone. Add photos from the session’s page once it has started.</p>
      <Field label="Book"><input required maxLength={200} {...text('book')} /></Field>
      <Field label="Author"><input maxLength={200} {...text('author')} /></Field>
      <CoverPicker title={f.book.trim()} author={f.author.trim()} covers={covers} hint="Tap the one to show on the shelf." />
      <MemberPicker label="Selected by" hint={pickerHint} value={f.selectedBy} chosen={picker} profiles={profiles ?? []} onChange={(selectedBy, uid) => { set({ selectedBy }); setPicked(uid); }} />
      <div className="three">
        <Field label="Date"><input required type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Starts"><input required type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="Ends"><input required type="time" value={f.end} onChange={(e) => set({ end: e.target.value })} /></Field>
      </div>
      <PlacePicker at={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null} onPick={set} />
      <Field label="Venue"><input required maxLength={200} {...text('venue')} /></Field>
      <Field label="Address"><input maxLength={400} {...text('address')} /></Field>
      <Field label="City (optional)" hint="After the session, people who aren’t members can see the venue’s name and city. Leave this empty to keep the place private, such as someone’s home."><input maxLength={100} {...text('city')} /></Field>
      <Field label="Details" hint="What to read, what to bring, anything else"><textarea rows={4} maxLength={3000} {...text('details')} /></Field>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>{busy ? 'Saving…' : 'Save session'}</button><button type="button" className="quiet" onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}
