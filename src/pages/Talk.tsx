import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import backend from '#backend';
import type { Comment, Reactions, Thread } from '../backend/types';
import { SpoilerInput, Spoilers, withoutSpoilers } from '../spoilers';
import { Author, Avatar, Confirm, Cover, Empty, Field, Loading, Problem, TabTitle, ago, submit, useAction, useClub, useLive } from '../ui';
import { MeetingGuide } from './Guide';

const EMOJI: [string, string][] = [['❤️', 'Love'], ['👍', 'Like'], ['😂', 'Funny'], ['😮', 'Surprised'], ['😢', 'Sad'], ['📚', 'Adding to my list']];
const PAGE = 30;

export function Talk() {
  const [count, setCount] = useState(PAGE);
  const [writing, setWriting] = useState(false);
  const { value, error } = useLive<Thread[]>((cb, err) => backend.watchThreads(count, cb, err), [count]);
  return (
    <div className="page narrow">
      <div className="title-row"><TabTitle tab="talk" />{!writing && <button onClick={() => setWriting(true)}>Start a thread</button>}</div>
      {writing && <NewThread onCancel={() => setWriting(false)} />}
      <Problem>{error}</Problem>
      {!value && !error && <Loading />}
      {value?.length === 0 && <Empty title="Nobody has said anything yet"><p>A thread opens by itself for each book. You can start one about anything else.</p></Empty>}
      <ul className="feed">{value?.map((t) => <li key={t.id}><ThreadRow t={t} /></li>)}</ul>
      {value && value.length === count && <button className="outline" onClick={() => setCount(count + PAGE)}>Show older threads</button>}
    </div>
  );
}

function ThreadRow({ t }: { t: Thread }) {
  const { byId } = useClub();
  const p = t.authorId ? byId.get(t.authorId) : undefined;
  return (
    <Link to={`/talk/${t.id}`} className="thread">
      {t.kind === 'book' ? <Cover title={t.title} size="s" /> : <Avatar profile={p} size={44} />}
      <div>
        <h2>{t.title}</h2>
        <p>{t.kind === 'book' ? `Book of the month${t.bookAuthor ? `, by ${t.bookAuthor}` : ''}` : `${p?.displayName ?? 'Former member'}: ${withoutSpoilers(t.body)}`}</p>
        <small>{t.commentCount === 0 ? 'No comments yet' : `${t.commentCount} comment${t.commentCount > 1 ? 's' : ''}, last ${ago(t.lastActivityAt)}`}</small>
      </div>
    </Link>
  );
}

function NewThread({ onCancel }: { onCancel: () => void }) {
  const nav = useNavigate();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form className="panel" onSubmit={submit(() => run(async () => { nav(`/talk/${await backend.createThread(title.trim(), body.trim())}`); }))}>
      <Field label="Title"><input required autoFocus maxLength={150} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <SpoilerInput label="What’s on your mind?" rows={4} max={5000} value={body} onChange={setBody} />
      <Problem>{error}</Problem>
      <div className="row"><button disabled={busy}>Post</button><button type="button" className="quiet" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

export function ThreadPage() {
  const { id = '' } = useParams();
  const { me, isLeader } = useClub();
  const nav = useNavigate();
  const [count, setCount] = useState(100);
  const thread = useLive<Thread | null>((cb, err) => backend.watchThread(id, cb, err), [id]);
  const comments = useLive<Comment[]>((cb, err) => backend.watchComments(id, count, cb, err), [id, count]);
  const t = thread.value;
  if (thread.error) return <div className="page"><Problem>{thread.error}</Problem></div>;
  if (t === undefined) return <Loading />;
  if (t === null) return <div className="page"><Empty title="This thread is gone"><Link to="/talk">All threads</Link></Empty></div>;
  const canDelete = isLeader || (t.kind === 'member' && t.authorId === me.uid);
  return (
    <div className="page narrow">
      <Link to="/talk" className="back">All threads</Link>
      <article className="post">
        {t.kind === 'book'
          ? <div className="book-head"><Cover title={t.title} size="s" /><div><h1>{t.title}</h1><p>{t.bookAuthor && `by ${t.bookAuthor}. `}Share what you think, and hide any spoilers.</p></div></div>
          : <><h1>{t.title}</h1><Byline uid={t.authorId} at={t.createdAt} />{t.body && <p className="prose"><Spoilers text={t.body} /></p>}</>}
        <div className="under"><Reacts reactions={t.reactions} threadId={t.id} commentId={null} />
          {canDelete && <Confirm label="Delete thread" question="Delete this thread and all its comments? This can’t be undone." yes="Delete thread" onYes={async () => { await backend.deleteThread(t.id); nav('/talk'); }} />}</div>
      </article>
      {t.kind === 'book' && <><MeetingGuide t={t} /><h2>Discussion</h2></>}
      <Problem>{comments.error}</Problem>
      {comments.value?.length === count && <button className="outline" onClick={() => setCount(count + 100)}>Show earlier comments</button>}
      <ul className="comments">{comments.value?.map((c) => (
        <li key={c.id}>
          <Byline uid={c.authorId} at={c.createdAt} />
          <p className="prose"><Spoilers text={c.body} /></p>
          <div className="under"><Reacts reactions={c.reactions} threadId={t.id} commentId={c.id} />
            {(isLeader || c.authorId === me.uid) && <Confirm label="Delete" question="Delete this comment? This can’t be undone." yes="Delete comment" onYes={() => backend.deleteComment(t.id, c.id)} />}</div>
        </li>))}</ul>
      <Reply threadId={t.id} />
    </div>
  );
}

function Byline({ uid, at }: { uid: string | null; at: number }) {
  const { byId } = useClub();
  return <div className="byline"><Avatar profile={uid ? byId.get(uid) : undefined} size={32} /><Author uid={uid} /><time>{ago(at)}</time></div>;
}

function Reply({ threadId }: { threadId: string }) {
  const [body, setBody] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form className="reply" onSubmit={submit(async () => { if (body.trim() && await run(() => backend.addComment(threadId, body.trim()))) setBody(''); })}>
      <SpoilerInput label="Add a comment" rows={2} max={3000} value={body} onChange={setBody}><button disabled={busy || !body.trim()}>Comment</button></SpoilerInput>
      <Problem>{error}</Problem>
    </form>
  );
}

function Reacts({ reactions, threadId, commentId }: { reactions: Reactions; threadId: string; commentId: string | null }) {
  const { me, byId } = useClub();
  const [open, setOpen] = useState(false);
  const { error, run } = useAction();
  const mine = reactions[me.uid];
  const toggle = (e: string) => { setOpen(false); void run(() => backend.react(threadId, commentId, mine === e ? null : e)); };
  const names = (e: string) => Object.entries(reactions).filter(([, v]) => v === e).map(([u]) => (u === me.uid ? 'You' : byId.get(u)?.displayName ?? 'Former member'));
  return (
    <div className="reacts">
      {EMOJI.map(([e, label]) => { const who = names(e); return who.length > 0 && <button key={e} type="button" className="chip" aria-pressed={mine === e} aria-label={`${label}: ${who.join(', ')}`} title={who.join(', ')} onClick={() => toggle(e)}>{e} {who.length}</button>; })}
      <button type="button" className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>React</button>
      {open && <div className="choices">{EMOJI.map(([e, label]) => <button key={e} type="button" aria-label={label} title={label} aria-pressed={mine === e} onClick={() => toggle(e)}>{e}</button>)}</div>}
      <Problem>{error}</Problem>
    </div>
  );
}
