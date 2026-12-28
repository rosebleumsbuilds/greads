import { useEffect, useRef, useState } from 'react';
import backend from '#backend';
import type { Session, Spot } from '../backend/types';
import { Avatar, Problem, submit, useAction, useClub, useLive } from '../ui';

const ROWS = 4; // pictures piled up at one place before the rest are listed below the shelf

const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
function daysToGo(s: Session) {
  const days = Math.round((midnight(s.startsAt) - midnight(Date.now())) / 864e5);
  return days > 0 ? `${days} day${days > 1 ? 's' : ''} to go.` : 'Today’s the day!';
}

/** Piles up members who are too close together to stand side by side. `gap` is a picture's width in percent of the shelf. */
function pile(spots: Spot[], gap: number) {
  const last: number[] = []; // the furthest spot taken in each row
  return [...spots].sort((a, b) => a.percent - b.percent || a.updatedAt - b.updatedAt).map((s) => {
    let row = 0;
    while (row in last && s.percent - last[row] < gap) row++;
    last[row] = s.percent;
    return { ...s, row };
  });
}

/** How far each member is through the next session's book. Nobody appears until they save a spot. */
export function Progress({ session }: { session: Session }) {
  const { me, byId, profiles } = useClub();
  const { value, error } = useLive<Spot[]>((cb, err) => backend.watchSpots(session.id, cb, err), [session.id]);
  const shelf = useRef<HTMLUListElement>(null);
  const [gap, setGap] = useState(20);
  useEffect(() => {
    const el = shelf.current!;
    const size = new ResizeObserver(() => setGap((parseFloat(getComputedStyle(el).getPropertyValue('--who')) / el.clientWidth) * 100));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  const spots = (value ?? []).filter((s) => byId.has(s.uid)); // only people still in the club
  const placed = pile(spots, gap);
  const shown = placed.filter((s) => s.row < ROWS), rest = placed.filter((s) => s.row >= ROWS);
  const rows = Math.max(1, ...shown.map((s) => s.row + 1));
  const done = spots.filter((s) => s.percent === 100).length;
  const name = (s: Spot) => (s.uid === me.uid ? 'You' : byId.get(s.uid)!.displayName);
  return (
    <section className="progress floor" aria-labelledby="progress">
      <div className="card">
        <h2 id="progress">How far are we?</h2>
        <p>{daysToGo(session)} {done ? `${done} of ${profiles?.length} members ${done === 1 ? 'has' : 'have'} finished.` : value && (spots.length ? 'Nobody has finished yet.' : 'Be the first to save your spot.')}</p>
        <Problem>{error}</Problem>
        <div className="track">
          <ul ref={shelf} style={{ height: `calc(${rows} * var(--row))` }}>{shown.map((s) => (
            <li key={s.uid} className={s.uid === me.uid ? 'me' : ''} title={name(s)} style={{ left: `${s.percent}%`, bottom: `calc(${s.row} * var(--row))` }}>
              <span>{name(s).split(' ')[0]}</span><b>{s.percent}%</b><Avatar profile={byId.get(s.uid)} size={50} /></li>))}</ul>
          <div className="board" />
          <div className="ends" aria-hidden="true"><span>Page one</span><span>The end</span></div>
        </div>
        {rest.length > 0 && <p>Also here: {rest.map((s) => `${name(s)} ${s.percent}%`).join(', ')}.</p>}
        {value && <MySpot key={me.uid} session={session} saved={value.find((s) => s.uid === me.uid)?.percent} />}
      </div>
    </section>
  );
}

function MySpot({ session, saved }: { session: Session; saved?: number }) {
  const [moved, setMoved] = useState<number | null>(null);
  const { busy, error, run } = useAction();
  const at = moved ?? saved ?? 0;
  const save = async () => { if (await run(() => backend.saveSpot(session.id, at))) setMoved(null); };
  return (
    <form className="mine" onSubmit={submit(save)}>
      <label><span>I’m at</span><input type="range" min={0} max={100} value={at} aria-valuetext={`${at}%`} onChange={(e) => setMoved(Number(e.target.value))} /><output>{at}%</output></label>
      <button disabled={busy || at === saved}>{at === saved ? 'Spot saved' : at === 100 ? 'I finished!' : 'Save my spot'}</button>
      {saved !== undefined && <button type="button" className="quiet" disabled={busy} onClick={() => run(async () => { await backend.deleteSpot(session.id); setMoved(null); })}>Take me off</button>}
      <Problem>{error}</Problem>
    </form>
  );
}
