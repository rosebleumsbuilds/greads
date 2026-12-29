import { useSearchParams } from 'react-router-dom';
import backend from '#backend';
import type { Account, CalendarSettings } from '../backend/types';
import { QUESTIONS } from '../join';
import { ago, Avatar, Confirm, Loading, Problem, useAction, useClub, useLive } from '../ui';

const RESULT: Record<string, string> = {
  connected: 'Google is connected. Upcoming sessions have been sent out, and members can add photos.',
  nophotos: 'Google Calendar is connected, but not Drive, so photos are off. Connect again and tick both boxes.',
  declined: 'Google wasn’t connected because access wasn’t allowed. Try again and tick both boxes.',
  expired: 'That took too long, so nothing was connected. Try again.',
  failed: 'Google couldn’t be connected. Try again.',
};

export function Admin({ accounts, error }: { accounts?: Account[]; error?: string }) {
  const { me, byId } = useClub();
  const [params] = useSearchParams();
  const result = RESULT[params.get('calendar') ?? ''];
  if (error) return <div className="page"><Problem>{error}</Problem></div>;
  if (!accounts) return <Loading />;
  const by = (status: Account['status']) => accounts.filter((a) => a.status === status).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const asked = by('rejected').filter((a) => a.deletionRequestedAt).sort((a, b) => a.deletionRequestedAt! - b.deletionRequestedAt!);
  const pending = by('pending'), approved = by('approved'), rejected = by('rejected').filter((a) => !a.deletionRequestedAt), unverified = by('unverified');
  return (
    <div className="page narrow">
      <h1>Leader’s desk</h1>
      {result && <p className="note" role="status">{result}</p>}
      <h2>Waiting for approval</h2>
      {pending.length ? <ul className="accounts">{pending.map((a) => <li key={a.uid}><Person a={a} /><div className="row"><Do uid={a.uid} action="approve">Approve</Do><Do uid={a.uid} action="reject" quiet>Decline</Do></div><AnswersOf a={a} open /></li>)}</ul>
        : <p className="muted">Nobody is waiting.</p>}
      {unverified.length > 0 && <p className="muted">{unverified.length} {unverified.length > 1 ? 'people haven’t' : 'person hasn’t'} verified their email yet.</p>}
      {asked.length > 0 && <>
        <h2>Asked to delete their data</h2>
        <p className="muted">The privacy policy promises this within 30 days of the day they asked.</p>
        <ul className="accounts">{asked.map((a) => <li key={a.uid}><Person a={a} note={`Asked ${ago(a.deletionRequestedAt!)}`} /><div className="row"><DeleteData a={a} /></div></li>)}</ul></>}
      <h2>Google Calendar and photos</h2>
      <Calendar />
      <h2>Members</h2>
      <ul className="accounts">{approved.map((a) => (
        <li key={a.uid}><Avatar profile={byId.get(a.uid)} /><Person a={a} />
          {a.uid !== me.uid && <div className="row">
            {a.role === 'admin' ? <Do uid={a.uid} action="makeMember" quiet>Remove as leader</Do>
              : <Confirm label="Make leader" className="quiet" question={`Make ${a.displayName} a leader? They can then approve people, edit sessions and delete posts.`} yes="Make leader" onYes={() => backend.review(a.uid, 'makeLeader')} />}
            <Confirm label="Remove" question={`Remove ${a.displayName}? They lose access straight away and their calendar invites are withdrawn.`} yes="Remove member" onYes={() => backend.review(a.uid, 'reject')} />
          </div>}<AnswersOf a={a} /></li>))}</ul>
      {rejected.length > 0 && <><h2>Declined, removed or left</h2><ul className="accounts">{rejected.map((a) => <li key={a.uid}><Person a={a} /><div className="row"><Do uid={a.uid} action="approve" quiet>Let in</Do><DeleteData a={a} quiet /></div><AnswersOf a={a} /></li>)}</ul></>}
    </div>
  );
}

const DeleteData = ({ a, quiet }: { a: Account; quiet?: boolean }) => (
  <Confirm label="Delete their data" className={quiet ? 'quiet' : ''} yes="Delete for good" onYes={() => backend.deleteMember(a.uid)}
    question={`Delete ${a.displayName}’s account, profile and session photos? Their threads, comments and reviews stay, marked “(Deleted member)”. This can’t be undone.`} />
);

/** What they wrote when they asked to join. People who joined before the questions have none. */
const AnswersOf = ({ a, open }: { a: Account; open?: boolean }) => (a.answers ? (
  <details className="answers" open={open}><summary>{a.firstName || a.displayName}’s answers</summary>
    <dl>{QUESTIONS.map(({ key, ask }) => <div key={key}><dt>{ask}</dt><dd>{a.answers![key]}</dd></div>)}</dl></details>
) : null);

const Person = ({ a, note }: { a: Account; note?: string }) => <div className="person"><strong>{a.displayName}{a.role === 'admin' && ', leader'}</strong><span>@{a.username}</span><span>{a.email}</span>{note && <span>{note}</span>}</div>;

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
        {value.photos ? <p>Members’ photos are saved in your Google Drive, in a folder called GReads Book Club photos. Keep that folder private: anyone you make an editor could delete from it.</p>
          : <><p>Google Drive isn’t connected, so members can’t add photos.</p><button disabled={busy} onClick={() => run(() => backend.connectCalendar())}>Connect Google Drive</button></>}
        <Confirm label="Disconnect" question="Disconnect Google? Invites already sent stay, but changes won’t reach anyone, and photos won’t show." yes="Disconnect" onYes={() => backend.disconnectCalendar()} /></>
        : <><p>{value.error ?? 'Connect your Google account once. Members then get calendar invites for every session, and their photos are saved in your Google Drive. The app only sees the calendar and files it makes.'}</p>
          <button disabled={busy} onClick={() => run(() => backend.connectCalendar())}>Connect Google</button></>}
      <Problem>{error}</Problem>
    </div>
  );
}
