import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { addPin, loadMaps } from '../maps';
import type { Session } from '../backend/types';
import { Cover, Empty, Loading, Problem, dateOf, monthOf, timeOf, useClub } from '../ui';
import { PhotoStrip } from './Sessions';

type Point = { lat: number; lng: number };
interface Spot extends Point { key: string; venue: string; sessions: Session[] }

/** Sessions at the same cafe (within about 10 metres) share a pin. */
function toSpots(sessions: Session[]): Spot[] {
  const spots = new Map<string, Spot>();
  for (const s of sessions) {
    if (s.lat == null || s.lng == null || s.endsAt >= Date.now()) continue;
    const key = `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`;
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

export function MapPage() {
  const { sessions } = useClub();
  const spots = useMemo(() => toSpots(sessions ?? []), [sessions]);
  const [selected, setSelected] = useState<string | null>(null);
  const spot = spots.find((s) => s.key === selected);
  if (!sessions) return <Loading />;
  if (!spots.length) return <div className="page"><Empty title="The map is empty for now"><p>After each session, its cafe is pinned here with the book, the date and photos.</p></Empty></div>;
  return (
    <div className="map-page">
      {import.meta.env.VITE_DEMO ? <PreviewMap spots={spots} selected={selected} onSelect={setSelected} /> : <LiveMap spots={spots} selected={selected} onSelect={setSelected} />}
      <aside className="map-side">
        {spot ? <>
          <button className="quiet" onClick={() => setSelected(null)}>Back to all places</button>
          <h1>{spot.venue}</h1>
          {spot.sessions.map((s) => (
            <article key={s.id} className="visit">
              <div className="book-head"><Cover title={s.book} size="s" /><div><p className="when">{monthOf(s)}</p><h2>{s.book}</h2>{s.author && <p>by {s.author}</p>}</div></div>
              <p>{dateOf(s)}<br />{timeOf(s)}{s.address && <><br />{s.venue}, {s.address}</>}</p>
              <PhotoStrip id={s.id} book={s.book} />
              <Link to={`/sessions/${s.id}`}>See the session and all its photos</Link>
            </article>))}
        </> : <>
          <Link to="/" className="back">Home</Link>
          <h1>Where we’ve met</h1>
          <ul className="places">{spots.map((s) => <li key={s.key}><button onClick={() => setSelected(s.key)}><strong>{s.venue}</strong><span>{s.sessions.map((x) => x.book).join(', ')}</span></button></li>)}</ul>
        </>}
      </aside>
    </div>
  );
}

interface MapProps { spots: Spot[]; selected: string | null; onSelect: (key: string) => void }
const pinLabel = (s: Spot) => `${s.venue}, ${s.sessions.length} session${s.sessions.length > 1 ? 's' : ''}`;

function LiveMap({ spots, selected, onSelect }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const { maps, problem } = useMaps();

  useEffect(() => {
    if (!maps || !box.current) return;
    map.current ??= new maps.Map(box.current, { ...OPTIONS, center: spots[0], zoom: 14 });
    const bounds = new maps.LatLngBounds();
    const remove = spots.map((s) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'pin';
      button.setAttribute('aria-label', pinLabel(s));
      button.textContent = String(s.sessions.length);
      button.onclick = () => onSelect(s.key);
      buttons.current.set(s.key, button);
      bounds.extend(s);
      return addPin(maps, map.current!, s, button);
    });
    if (spots.length > 1) map.current.fitBounds(bounds, 60);
    return () => { remove.forEach((f) => f()); buttons.current.clear(); };
  }, [maps, spots, onSelect]);

  useEffect(() => {
    buttons.current.forEach((b, key) => b.setAttribute('aria-pressed', String(key === selected)));
    const s = spots.find((x) => x.key === selected);
    if (s) map.current?.panTo(s);
  }, [selected, spots, maps]);

  return <div className="map">{problem ? <Problem>{problem}</Problem> : <div ref={box} className="map-box" />}</div>;
}

/** The preview page can't load Google Maps, so it shows the same pins on a plain ground. */
function PreviewMap({ spots, selected, onSelect }: MapProps) {
  const lats = spots.map((s) => s.lat), lngs = spots.map((s) => s.lng);
  const place = (v: number, all: number[]) => { const lo = Math.min(...all), hi = Math.max(...all); return hi === lo ? 50 : 18 + ((v - lo) / (hi - lo)) * 64; };
  return (
    <div className="map preview-map">
      {spots.map((s) => <button key={s.key} className="pin" aria-label={pinLabel(s)} aria-pressed={s.key === selected} onClick={() => onSelect(s.key)} style={{ left: `${place(s.lng, lngs)}%`, top: `${100 - place(s.lat, lats)}%` }}>{s.sessions.length}</button>)}
      <p>Your real Google map appears here once the app is set up. Tap a pin.</p>
    </div>
  );
}

/** Search for the cafe, or tap the map, to set where the pin goes. */
export function PlacePicker({ at, onPick }: { at: Point | null; onPick: (p: Point & { venue?: string; address?: string }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { maps, problem } = useMaps();
  const [text, setText] = useState('');
  const [results, setResults] = useState<(Point & { venue: string; address: string })[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const map = useRef<google.maps.Map | null>(null);
  const pick = useRef(onPick); pick.current = onPick;

  useEffect(() => {
    if (!maps || !box.current || map.current) return;
    map.current = new maps.Map(box.current, { ...OPTIONS, center: at ?? { lat: 10, lng: 110 }, zoom: at ? 16 : 3 });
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

  if (import.meta.env.VITE_DEMO) return <p className="note">In the real app, you search for the cafe on Google Maps here and it fills in the venue, address and pin.</p>;

  const search = async () => {
    if (!maps || !text.trim()) return;
    setBusy(true); setError(null);
    try {
      const { places } = await maps.places.Place.searchByText({ textQuery: text.trim(), fields: ['displayName', 'formattedAddress', 'location'], maxResultCount: 5, locationBias: map.current?.getZoom()! > 8 ? map.current!.getCenter() : undefined });
      setResults(places.filter((p) => p.location).map((p) => ({ venue: p.displayName ?? '', address: p.formattedAddress ?? '', lat: p.location!.lat(), lng: p.location!.lng() })));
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
      <small>{at ? 'Pinned. Tap the map to move the pin.' : 'Without a pin, the session won’t show on the map.'}</small>
    </fieldset>
  );
}
