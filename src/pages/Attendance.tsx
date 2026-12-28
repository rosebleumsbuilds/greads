import { useState } from 'react';
import { Link } from 'react-router-dom';
import backend from '#backend';
import type { Profile, Reply, Session } from '../backend/types';
import { Avatar, Problem, submit, useAction, useClub, useLive } from '../ui';

const GROUPS: [Reply, string][] = [['yes', 'Going'], ['maybe', 'Maybe'], ['no', 'Can’t come'], ['none', 'No reply yet']];
const MINE: Record<Reply, string> = { yes: 'You said yes.', maybe: 'You said maybe.', no: 'You said you can’t come.', none: 'You haven’t replied yet.' };

const useReplies = (id: string) => useLive<Record<string, Reply> | null>((cb, err) => backend.watchReplies(id, cb, err), [id]);
const byName = (a: Profile, b: Profile) => a.displayName.localeCompare(b.displayName);

const Guests = ({ people }: { people: Profile[] }) => (
  <ul className="guests">{people.map((p) => <li key={p.uid}><Link to={`/members/${p.uid}`}><Avatar profile={p} size={44} />{p.displayName}</Link></li>)}</ul>
);

/** Members grouped by their answer to the calendar invite. */
function Replies({ replies }: { replies: Record<string, Reply> }) {
  const { profiles } = useClub();
  return GROUPS.map(([reply, label]) => {
    const people = profiles?.filter((p) => replies[p.uid] === reply).sort(byName) ?? [];
    return people.length > 0 && <div key={reply}><h3>{label} <span>({people.length})</span></h3><Guests people={people} /></div>;
  });
}

/** Google Calendar, opened on the day of the session. */
function calendarDay(s: Session) {
  const d = new Date(s.startsAt);
  return `https://calendar.google.com/calendar/r/day/${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export function WhosComing({ s }: { s: Session }) {
  const { me } = useClub();
  const { value: replies, error } = useReplies(s.id);
  const mine = replies?.[me.uid];
  return (
    <section className="coming">
      <h2>Who’s coming</h2>
      <Problem>{error}</Problem>
      {replies === null && <p className="muted">Replies show here once the Google Calendar invites have gone out.</p>}
      {mine && <div className="note">
        <p>{MINE[mine]} {mine === 'none' ? 'Answer' : 'To change it, answer'} the invite sent to {me.email}, by email or in Google Calendar.</p>
        <a className="button" href={calendarDay(s)} target="_blank" rel="noreferrer">Open Google Calendar</a>
      </div>}
      {replies && <><Replies replies={replies} /><p><small>Replies come from Google Calendar and can take a few minutes to show.</small></p></>}
    </section>
  );
}

export function WhoCame({ s }: { s: Session }) {
  const { isLeader, profiles, byId } = useClub();
  const { value: present, error: loadError } = useLive<string[] | null>((cb, err) => backend.watchAttendance(s.id, cb, err), [s.id]);
  const { value: replies, error: repliesError } = useReplies(s.id);
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const { busy, error, run } = useAction();
  const problem = loadError ?? repliesError;
  if (problem) return <Problem>{problem}</Problem>;
  if (present === undefined || replies === undefined || !profiles) return null;

  if (draft) {
    const tick = (uid: string, on: boolean) => { const next = new Set(draft); if (on) next.add(uid); else next.delete(uid); setDraft(next); };
    const save = async () => { if (await run(() => backend.saveAttendance(s.id, [...draft]))) setDraft(null); };
    const here = profiles.filter((p) => draft.has(p.uid)).length;
    return (
      <form className="came" onSubmit={submit(save)}>
        <h2>Who came?</h2>
        {!present && replies && <p className="muted">Everyone who said yes is already ticked.</p>}
        <ul className="ticks">{[...profiles].sort(byName).map((p) => {
          const reply = replies?.[p.uid];
          return <li key={p.uid}><label><input type="checkbox" checked={draft.has(p.uid)} disabled={busy} onChange={(e) => tick(p.uid, e.target.checked)} />
            <Avatar profile={p} size={44} /><span>{p.displayName}{reply && <small>{{ yes: 'Said yes', maybe: 'Said maybe', no: 'Said no', none: 'Didn’t reply' }[reply]}</small>}</span></label></li>;
        })}</ul>
        <Problem>{error}</Problem>
        <div className="row"><button disabled={busy}>{busy ? 'Saving…' : `Save, ${here} came`}</button><button type="button" className="quiet" disabled={busy} onClick={() => setDraft(null)}>Cancel</button></div>
      </form>
    );
  }

  const start = () => setDraft(new Set(present ?? profiles.filter((p) => replies?.[p.uid] === 'yes').map((p) => p.uid)));
  if (present) {
    const people = present.flatMap((uid) => byId.get(uid) ?? []).sort(byName);
    const gone = present.length - people.length;
    return (
      <section className="came">
        <div className="title-row"><h2>Who came ({present.length})</h2>{isLeader && <button type="button" className="quiet" onClick={start}>Edit</button>}</div>
        <Guests people={people} />
        {gone > 0 && <p className="muted">And {gone} former member{gone > 1 ? 's' : ''}.</p>}
      </section>
    );
  }
  if (!isLeader && !replies) return null;
  return (
    <section className="coming">
      <h2>{replies ? 'Calendar replies' : 'Who came'}</h2>
      {replies && <Replies replies={replies} />}
      {isLeader && <div className="row"><button type="button" onClick={start}>Record who came</button></div>}
    </section>
  );
}
