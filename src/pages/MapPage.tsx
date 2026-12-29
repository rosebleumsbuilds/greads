import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { addPin, loadMaps } from '../maps';
import backend from '#backend';
import type { Cafe, Session } from '../backend/types';
import { Author, Confirm, Cover, Field, Loading, Problem, TabTitle, dateOf, monthOf, submit, timeOf, useAction, useClub, useLive } from '../ui';
import { PhotoStrip, directions } from './Sessions';

type Point = { lat: number; lng: number };
interface Spot extends Point { key: string; venue: string; sessions: Session[] }

/** Sessions at the same cafe (within about 10 metres) share a pin. */
function toSpots(sessions: Session[]): Spot[] {
  const spots = new Map<string, Spot>();
  for (const s of sessions) {
    if (s.lat == null || s.lng == null || s.endsAt >= Date.now()) continue;
    const key = placeKey({ lat: s.lat, lng: s.lng });
    if (!spots.has(key)) spots.set(key, { key, lat: s.lat, lng: s.lng, venue: s.venue, sessions: [] });
    spots.get(key)!.sessions.push(s);
  }
  return [...spots.values()];
}

function useMaps() {
  const [maps, setMaps] = useState<typeof google.maps | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (import.meta.env.VITE_DEMO) return;
    let live = true;
    const refused = () => setProblem('Google Maps didn’t accept this app’s key. The leader can check it in the Google Cloud console.');
    window.addEventListener('greads-maps-refused', refused);
    loadMaps().then((m) => live && setMaps(() => m), () => live && setProblem('Google Maps couldn’t load. Check your connection, then reload.'));
    return () => { live = false; window.removeEventListener('greads-maps-refused', refused); };
  }, []);
  return { maps, problem };
}

const OPTIONS: google.maps.MapOptions = { mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: 'greedy' };
const ANYWHERE = { lat: 10, lng: 110 }; // with the map zoomed out, until there's a place to show

interface Pin extends Point { key: string; label: string; text: string; wish: boolean }
const placeKey = (p: Point) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

/** Where the club has met, and the cafes members would like to try. */
export function MapPage() {
  const { sessions, byId } = useClub();
  const cafes = useLive<Cafe[]>((cb, err) => backend.watchCafes(cb, err), []);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const spots = useMemo(() => toSpots(sessions ?? []), [sessions]);
  const votes = (c: Cafe) => Object.keys(c.votes).filter((u) => byId.has(u)); // only people still in the club
  // Once the club has met at a cafe, it counts as visited and leaves the wishlist.
  const wishes = (cafes.value ?? []).filter((c) => !spots.some((s) => s.key === placeKey(c))).sort((a, b) => votes(b).length - votes(a).length || a.createdAt - b.createdAt);
  // Compared as text, so a new vote doesn't redraw the pins and move the map.
  const drawn = JSON.stringify([
    ...spots.map((s): Pin => ({ key: s.key, lat: s.lat, lng: s.lng, wish: false, text: String(s.sessions.length), label: `${s.venue}, ${s.sessions.length} session${s.sessions.length > 1 ? 's' : ''}` })),
    ...[...wishes].sort((a, b) => a.createdAt - b.createdAt).map((c): Pin => ({ key: c.id, lat: c.lat, lng: c.lng, wish: true, text: '♥', label: `${c.venue}, on the wishlist` })),
  ]);
  const pins = useMemo(() => JSON.parse(drawn) as Pin[], [drawn]);
  const open = useCallback((key: string | null) => { setSelected(key); setAdding(false); }, []);
  const spot = spots.find((s) => s.key === selected);
  const wish = wishes.find((c) => c.id === selected);
  if (!sessions) return <Loading />;
  return (
    <div className="map-page">
      {import.meta.env.VITE_DEMO ? <PreviewMap pins={pins} selected={selected} onSelect={open} /> : <LiveMap pins={pins} selected={selected} onSelect={open} />}
      <aside className="map-side">
        {adding ? <SuggestCafe spots={spots} wishes={wishes} onDone={() => setAdding(false)} /> : spot ? <>
          <button className="quiet" onClick={() => open(null)}>Back to all places</button>
          <h1>{spot.venue}</h1>
          {spot.sessions.map((s) => (
            <article key={s.id} className="visit">
              <div className="book-head"><Cover title={s.book} size="s" /><div><p className="when">{monthOf(s)}</p><h2>{s.book}</h2>{s.author && <p>by {s.author}</p>}</div></div>
              <p>{dateOf(s)}<br />{timeOf(s)}{s.address && <><br />{s.venue}, {s.address}</>}</p>
              <PhotoStrip id={s.id} book={s.book} />
              <Link to={`/sessions/${s.id}`}>See the session and all its photos</Link>
            </article>))}
        </> : wish ? <Wish key={wish.id} c={wish} voters={votes(wish)} onBack={() => open(null)} /> : <>
          <TabTitle tab="setting" />
          <div className="title-row"><h2><i className="key wish" aria-hidden="true">♥</i>Where to next?</h2><button type="button" onClick={() => setAdding(true)}>Suggest a cafe</button></div>
          <Problem>{cafes.error}</Problem>
          {!cafes.value && !cafes.error && <Loading />}
          {cafes.value && !wishes.length && <p className="muted">The wishlist is empty. Know a good cafe?</p>}
          <ul className="places">{wishes.map((c) => <li key={c.id}><button onClick={() => open(c.id)}><strong>{c.venue}</strong><span>{votes(c).length} would go</span></button></li>)}</ul>
          <h2><i className="key" aria-hidden="true" />Where we’ve met</h2>
          {!spots.length && <p className="muted">After each session, its cafe is pinned here with the book, the date and photos.</p>}
          <ul className="places">{spots.map((s) => <li key={s.key}><button onClick={() => open(s.key)}><strong>{s.venue}</strong><span>{s.sessions.map((x) => x.book).join(', ')}</span></button></li>)}</ul>
        </>}
      </aside>
    </div>
  );
}

function Wish({ c, voters, onBack }: { c: Cafe; voters: string[]; onBack: () => void }) {
  const { me, byId, isLeader } = useClub();
  const { busy, error, run } = useAction();
  const going = !!c.votes[me.uid];
  return (
    <>
      <button className="quiet" onClick={onBack}>Back to all places</button>
      <h1>{c.venue}</h1>
      <p className="when">On the wishlist</p>
      {c.address && <p>{c.address}</p>}
      {c.note && <p>“{c.note}”</p>}
      <p className="by">Suggested by <Author uid={c.suggestedBy} /></p>
      <p><a href={directions(c)} target="_blank" rel="noreferrer">Open in Google Maps</a></p>
      <div className="row"><button type="button" className="chip" aria-pressed={going} disabled={busy} onClick={() => run(() => backend.voteCafe(c.id, !going))}>{going ? '✓ You’d go' : 'I’d go'}</button><span>{voters.length} would go</span></div>
      {voters.length > 0 && <small>{voters.map((u) => (u === me.uid ? 'You' : byId.get(u)!.displayName)).join(', ')}</small>}
      <Problem>{error}</Problem>
      <div className="row">
        {isLeader && <Link className="button" to="/sessions/new" state={{ venue: c.venue, address: c.address, lat: c.lat, lng: c.lng }}>Plan a session here</Link>}
        {(isLeader || c.suggestedBy === me.uid) && <Confirm label="Remove" question={`Take ${c.venue} off the wishlist?`} yes="Remove it" onYes={() => backend.deleteCafe(c.id)} />}
      </div>
    </>
  );
}

function SuggestCafe({ spots, wishes, onDone }: { spots: Spot[]; wishes: Cafe[]; onDone: () => void }) {
  const [f, setF] = useState<{ venue: string; address: string; note: string; at: Point | null }>({ venue: '', address: '', note: '', at: null });
  const { busy, error, run } = useAction();
  const known = f.at && (spots.some((s) => s.key === placeKey(f.at!)) ? 'We’ve already met here.' : wishes.some((c) => placeKey(c) === placeKey(f.at!)) ? 'This cafe is already on the wishlist. Tap it there to say you’d go.' : null);
  const save = async () => {
    if (f.at && !known && await run(() => backend.suggestCafe({ venue: f.venue.trim(), address: f.address.trim(), note: f.note.trim(), ...f.at! }))) onDone();
  };
  return (
    <form onSubmit={submit(save)}>
      <h1>Suggest a cafe</h1>
      <PlacePicker at={f.at} without="Search for the cafe or tap the map. A suggestion needs a pin." onPick={({ lat, lng, city: _, ...found }) => setF((v) => ({ ...v, ...found, at: { lat, lng } }))} />
      <Problem>{known}</Problem>
      <Field label="Cafe name"><input required maxLength={200} pattern=".*\S.*" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></Field>
      <Field label="Address (optional)"><input maxLength={400} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
      <Field label="Why this one? (optional)"><textarea rows={2} maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy || !f.at || !!known}>{busy ? 'Saving…' : 'Add to the wishlist'}</button><button type="button" className="quiet" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

interface MapProps { pins: Pin[]; selected: string | null; onSelect: (key: string) => void }

function LiveMap({ pins, selected, onSelect }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const { maps, problem } = useMaps();

  useEffect(() => {
    if (!maps || !box.current) return;
    map.current ??= new maps.Map(box.current, { ...OPTIONS, center: pins[0] ?? ANYWHERE, zoom: pins.length ? 14 : 3 });
    const bounds = new maps.LatLngBounds();
    const remove = pins.map((p) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = p.wish ? 'pin wish' : 'pin';
      button.setAttribute('aria-label', p.label);
      button.textContent = p.text;
      button.onclick = () => onSelect(p.key);
      buttons.current.set(p.key, button);
      bounds.extend(p);
      return addPin(maps, map.current!, p, button);
    });
    if (pins.length > 1) map.current.fitBounds(bounds, 60);
    else if (pins.length) { map.current.setCenter(pins[0]); map.current.setZoom(14); }
    return () => { remove.forEach((f) => f()); buttons.current.clear(); };
  }, [maps, pins, onSelect]);

  useEffect(() => {
    buttons.current.forEach((b, key) => b.setAttribute('aria-pressed', String(key === selected)));
    const p = pins.find((x) => x.key === selected);
    if (p) map.current?.panTo(p);
  }, [selected, pins, maps]);

  return <div className="map">{problem ? <Problem>{problem}</Problem> : <div ref={box} className="map-box" />}</div>;
}

/** The preview page can't load Google Maps, so it shows the same pins on a plain ground. */
function PreviewMap({ pins, selected, onSelect }: MapProps) {
  const lats = pins.map((s) => s.lat), lngs = pins.map((s) => s.lng);
  const place = (v: number, all: number[]) => { const lo = Math.min(...all), hi = Math.max(...all); return hi === lo ? 50 : 18 + ((v - lo) / (hi - lo)) * 64; };
  return (
    <div className="map preview-map">
      {pins.map((p) => <button key={p.key} className={p.wish ? 'pin wish' : 'pin'} aria-label={p.label} aria-pressed={p.key === selected} onClick={() => onSelect(p.key)} style={{ left: `${place(p.lng, lngs)}%`, top: `${100 - place(p.lat, lats)}%` }}>{p.text}</button>)}
      <p>Your real Google map appears here once the app is set up. Tap a pin.</p>
    </div>
  );
}

// The preview can't search Google, so it offers these instead.
const SAMPLES = [['Corner Crumb', 14.5601, 121.0581], ['Slow Sip Cafe', 14.5741, 121.0519], ['Bean There', 14.5468, 121.0432]] as const;

const cityOf = (p: google.maps.places.Place) => ['locality', 'postal_town', 'administrative_area_level_3', 'administrative_area_level_2']
  .map((type) => p.addressComponents?.find((c) => c.types.includes(type))?.longText).find(Boolean) ?? '';

/** Search for the cafe, or tap the map, to set where the pin goes. */
export function PlacePicker({ at, onPick, without = 'Without a pin, the session won’t show on the map.' }: { at: Point | null; without?: string; onPick: (p: Point & { venue?: string; address?: string; city?: string }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { maps, problem } = useMaps();
  const [text, setText] = useState('');
  const [results, setResults] = useState<(Point & { venue: string; address: string; city: string })[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const map = useRef<google.maps.Map | null>(null);
  const pick = useRef(onPick); pick.current = onPick;

  useEffect(() => {
    if (!maps || !box.current || map.current) return;
    map.current = new maps.Map(box.current, { ...OPTIONS, center: at ?? ANYWHERE, zoom: at ? 16 : 3 });
    map.current.addListener('click', (e: google.maps.MapMouseEvent) => { if (e.latLng) pick.current({ lat: e.latLng.lat(), lng: e.latLng.lng() }); });
  }, [maps, at]);
  useEffect(() => {
    if (!maps || !map.current || !at) return;
    map.current.panTo(at);
    if ((map.current.getZoom() ?? 0) < 15) map.current.setZoom(16);
    const dot = document.createElement('button');
    dot.type = 'button'; dot.className = 'pin'; dot.tabIndex = -1; dot.setAttribute('aria-label', 'Chosen place');
    return addPin(maps, map.current, at, dot);
  }, [maps, at?.lat, at?.lng]);

  if (import.meta.env.VITE_DEMO) return (
    <div className="note"><p>In the real app, you search for the cafe on Google Maps here. In this preview, tap a sample cafe instead:</p>
      <div className="row">{SAMPLES.map(([venue, lat, lng]) => <button key={venue} type="button" className="chip" aria-pressed={at?.lat === lat} onClick={() => onPick({ venue, address: 'Sample address', city: 'Makati', lat, lng })}>{venue}</button>)}</div></div>
  );

  const search = async () => {
    if (!maps || !text.trim()) return;
    setBusy(true); setError(null);
    try {
      const { places } = await maps.places.Place.searchByText({ textQuery: text.trim(), fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'], maxResultCount: 5, locationBias: map.current?.getZoom()! > 8 ? map.current!.getCenter() : undefined });
      setResults(places.filter((p) => p.location).map((p) => ({ venue: p.displayName ?? '', address: p.formattedAddress ?? '', city: cityOf(p), lat: p.location!.lat(), lng: p.location!.lng() })));
    } catch (e) { console.error(e); setError('The search didn’t work. You can still tap the map and type the venue yourself.'); }
    finally { setBusy(false); }
  };
  return (
    <fieldset className="picker">
      <legend>Find the cafe</legend>
      <div className="search">
        <input type="search" aria-label="Cafe name or address" placeholder="Cafe name or address" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }} />
        <button type="button" className="outline" disabled={!maps || busy} onClick={search}>Search</button>
      </div>
      {results && (results.length ? <ul className="places">{results.map((r, i) => <li key={i}><button type="button" onClick={() => { onPick(r); setResults(null); }}><strong>{r.venue}</strong><span>{r.address}</span></button></li>)}</ul> : <p className="muted">No places found. Try adding the city.</p>)}
      <Problem>{error ?? problem}</Problem>
      {!problem && <div ref={box} className="picker-map" />}
      <small>{at ? 'Pinned. Tap the map to move the pin.' : without}</small>
    </fieldset>
  );
}
