import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import backend from '#backend';
import { Problem, submit, useAction, useClub } from '../ui';

/** What deleting someone's data covers. The privacy policy and `deleteMember` in functions/index.js say and do the same. */
export const DeletedAndKept = ({ left = false }: { left?: boolean }) => (
  <>
    <p><strong>Deleted:</strong> your account, your answers from when you asked to join, profile, profile picture, reading challenge, reading progress, votes, and the session photos you added.</p>
    <p><strong>Kept, without your name:</strong> threads you started, comments, reactions, meeting questions, reviews, and the books and cafes you suggested. They’ll say “(Deleted member)”. If you’d like any of your threads, comments or reviews gone too, {left ? 'ask a leader' : 'delete them before you leave'}.</p>
  </>
);

export function LeavePage() {
  const { me, isLeader } = useClub();
  const [deleteData, setDeleteData] = useState(false);
  const { busy, error, run } = useAction();
  if (isLeader) return <Navigate to={`/members/${me.uid}`} replace />;
  return (
    <form className="page narrow" onSubmit={submit(() => run(() => backend.leaveClub(deleteData)))}>
      <Link to={`/members/${me.uid}`} className="back">My profile</Link>
      <h1>Leave the club</h1>
      <p>You’ll lose access straight away, your profile will be hidden, and your calendar invites for upcoming sessions will be withdrawn. To come back, ask a leader to let you in again.</p>
      <label className="agree"><input type="checkbox" checked={deleteData} onChange={(e) => setDeleteData(e.target.checked)} /><span>Also ask for my data to be deleted</span></label>
      {deleteData
        ? <div className="panel"><DeletedAndKept /><p>A leader will do this within 30 days. After that it can’t be undone.</p></div>
        : <p className="muted">If you don’t tick this, your data is kept in case you come back. You can sign in and ask for it to be deleted later.</p>}
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>{deleteData ? 'Leave and ask to delete my data' : 'Leave the club'}</button><Link to={`/members/${me.uid}`}>Stay</Link></div>
    </form>
  );
}
