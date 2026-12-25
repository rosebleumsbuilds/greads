import { useSearchParams } from 'react-router-dom';
import backend from '#backend';
import type { Account, CalendarSettings } from '../backend/types';
import { Avatar, Confirm, Loading, Problem, useAction, useClub, useLive } from '../ui';

const RESULT: Record<string, string> = {
  connected: 'Google Calendar is connected. Upcoming sessions have been sent out.',
  declined: 'Google Calendar wasn’t connected because access wasn’t allowed. Try again and tick the calendar box.',
  expired: 'That took too long, so nothing was connected. Try again.',
  failed: 'Google Calendar couldn’t be connected. Try again.',
};

export function Admin({ accounts, error }: { accounts?: Account[]; error?: string }) {
  const { me, byId } = useClub();
  const [params] = useSearchParams();
  const result = RESULT[params.get('calendar') ?? ''];
  if (error) return <div className="page"><Problem>{error}</Problem></div>;
  if (!accounts) return <Loading />;
  const by = (status: Account['status']) => accounts.filter((a) => a.status === status).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const pending = by('pending'), approved = by('approved'), rejected = by('rejected'), unverified = by('unverified');
  return (
    <div className="page narrow">
      <h1>Leader’s desk</h1>
      {result && <p className="note" role="status">{result}</p>}
      <h2>Waiting for approval</h2>
      {pending.length ? <ul className="accounts">{pending.map((a) => <li key={a.uid}><Person a={a} /><div className="row"><Do uid={a.uid} action="approve">Approve</Do><Do uid={a.uid} action="reject" quiet>Decline</Do></div></li>)}</ul>
        : <p className="muted">Nobody is waiting.</p>}
      {unverified.length > 0 && <p className="muted">{unverified.length} {unverified.length > 1 ? 'people haven’t' : 'person hasn’t'} verified their email yet.</p>}
      <h2>Google Calendar</h2>
      <Calendar />
      <h2>Members</h2>
      <ul className="accounts">{approved.map((a) => (
        <li key={a.uid}><Avatar profile={byId.get(a.uid)} /><Person a={a} />
          {a.uid !== me.uid && <div className="row">
            {a.role === 'admin' ? <Do uid={a.uid} action="makeMember" quiet>Remove as leader</Do>
              : <Confirm label="Make leader" className="quiet" question={`Make ${a.displayName} a leader? They can then approve people, edit sessions and delete posts.`} yes="Make leader" onYes={() => backend.review(a.uid, 'makeLeader')} />}
            <Confirm label="Remove" question={`Remove ${a.displayName}? They lose access straight away and their calendar invites are withdrawn.`} yes="Remove member" onYes={() => backend.review(a.uid, 'reject')} />
          </div>}</li>))}</ul>
      {rejected.length > 0 && <><h2>Declined or removed</h2><ul className="accounts">{rejected.map((a) => <li key={a.uid}><Person a={a} /><Do uid={a.uid} action="approve" quiet>Let in</Do></li>)}</ul></>}
    </div>
  );
}

const Person = ({ a }: { a: Account }) => <div className="person"><strong>{a.displayName}{a.role === 'admin' && ', leader'}</strong><span>@{a.username}</span><span>{a.email}</span></div>;

function Do({ uid, action, quiet, children }: { uid: string; action: 'approve' | 'reject' | 'makeMember'; quiet?: boolean; children: string }) {
  const { busy, error, run } = useAction();
  return <><button className={quiet ? 'quiet' : ''} disabled={busy} onClick={() => run(() => backend.review(uid, action))}>{children}</button><Problem>{error}</Problem></>;
}

function Calendar() {
  const { value, error: loadError } = useLive<CalendarSettings>((cb, err) => backend.watchCalendar(cb, err), []);
  const { busy, error, run } = useAction();
  if (!value) return loadError ? <Problem>{loadError}</Problem> : <Loading />;
  return (
    <div className="note">
      {value.connected ? <><p>Connected. When you add or change an upcoming session, every member’s calendar is updated.</p>
        <Confirm label="Disconnect" question="Disconnect Google Calendar? Invites already sent stay, but changes won’t reach anyone." yes="Disconnect" onYes={() => backend.disconnectCalendar()} /></>
        : <><p>{value.error ?? 'Connect your Google account once, and members get calendar invites for every session. The app makes its own GReads calendar and can’t see your personal ones.'}</p>
          <button disabled={busy} onClick={() => run(() => backend.connectCalendar())}>Connect Google Calendar</button></>}
      <Problem>{error}</Problem>
    </div>
  );
}
