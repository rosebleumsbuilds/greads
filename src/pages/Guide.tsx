import { useState } from 'react';
import { Link } from 'react-router-dom';
import backend from '#backend';
import type { Question, Thread } from '../backend/types';
import { EVERY_BOOK } from '../guide';
import { SpoilerInput, Spoilers } from '../spoilers';
import { Author, Confirm, Problem, submit, useAction, useClub, useLive } from '../ui';

/** Takes members from a session to its book's thread, where the guide lives. */
export function GuideLink({ sessionId }: { sessionId: string }) {
  const { value } = useLive<string | null>((cb, err) => backend.watchSessionThread(sessionId, cb, err), [sessionId]);
  return value ? <Link className="button" to={`/talk/${value}`}>Meeting guide and discussion</Link> : null;
}

/** The questions for a book's meeting, and the box where members leave ideas for it. */
export function MeetingGuide({ t }: { t: Thread }) {
  const { me, isLeader, byId } = useClub();
  const { value, error } = useLive<Question[]>((cb, err) => backend.watchQuestions(t.id, cb, err), [t.id]);
  const pickers = (t.pickerIds ?? []).filter((u) => byId.has(u)); // only people still in the club
  const picked = pickers.includes(me.uid);
  const runs = picked || isLeader;
  // A leader's own ideas go in the box when a member is running the guide, so the choice stays with that member.
  const straightIn = picked || (isLeader && !pickers.length);
  const names = pickers.map((u) => byId.get(u)!.displayName).join(' and ');
  const guide = value?.filter((q) => q.guideAt !== null).sort((a, b) => a.guideAt! - b.guideAt!) ?? [];
  const box = value?.filter((q) => q.guideAt === null) ?? [];
  return (
    <section className="panel guide" aria-label="Meeting guide">
      <h2>Meeting guide</h2>
      <p>{picked ? 'You picked this book, so its questions are yours to choose. Write your own, or add ideas from the question box.'
        : names ? `${names} picked this book and chooses its questions. Leave ideas in the question box as you read.`
          : 'Leave ideas in the question box as you read. A leader chooses the questions for this book.'}</p>
      <h3>For every book</h3>
      <ol>{EVERY_BOOK.map((q) => <li key={q}>{q}</li>)}</ol>
      <h3>For this book</h3>
      <Problem>{error}</Problem>
      {value && !guide.length && <p className="muted">No questions chosen yet.</p>}
      <ol start={EVERY_BOOK.length + 1}>{guide.map((q) => <Row key={q.id} t={t} q={q} runs={runs} />)}</ol>
      {straightIn && <Ask t={t} inGuide />}
      <div className="box">
        <h3>Question box</h3>
        {value && !box.length && <p className="muted">The box is empty.{!straightIn && ' Add the first idea.'}</p>}
        <ul>{box.map((q) => <Row key={q.id} t={t} q={q} runs={runs} />)}</ul>
        {!straightIn && <Ask t={t} inGuide={false} />}
      </div>
    </section>
  );
}

function Row({ t, q, runs }: { t: Thread; q: Question; runs: boolean }) {
  const { me } = useClub();
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useAction();
  const inGuide = q.guideAt !== null;
  const ownInBox = q.authorId === me.uid && !inGuide;
  const canEdit = q.authorId === me.uid && (runs || !inGuide);
  if (editing && canEdit) return <li><QuestionForm label="Edit your question" start={q.text} save="Save" onSave={(text) => backend.editQuestion(t.id, q.id, text)} onDone={() => setEditing(false)} cancel /></li>;
  return (
    <li>
      <p><Spoilers text={q.text} /></p>
      <small className="by">From <Author uid={q.authorId} /></small>
      {(runs || ownInBox) && <div className="row">
        {runs && <button type="button" className={inGuide ? 'quiet' : 'outline'} disabled={busy} onClick={() => run(() => backend.setInGuide(t.id, q.id, !inGuide))}>{inGuide ? 'Move to the box' : 'Add to guide'}</button>}
        {canEdit && <button type="button" className="quiet" onClick={() => setEditing(true)}>Edit</button>}
        <Confirm label="Delete" question="Delete this question? This can’t be undone." yes="Delete question" onYes={() => backend.deleteQuestion(t.id, q.id)} />
      </div>}
      <Problem>{error}</Problem>
    </li>
  );
}

const Ask = ({ t, inGuide }: { t: Thread; inGuide: boolean }) => (
  <QuestionForm label={inGuide ? 'Write a question for this book' : 'Suggest a question'} start="" save={inGuide ? 'Add to guide' : 'Put it in the box'} onSave={(text) => backend.addQuestion(t.id, text, inGuide)} />
);

function QuestionForm({ label, start, save, onSave, onDone, cancel }: { label: string; start: string; save: string; onSave: (text: string) => Promise<void>; onDone?: () => void; cancel?: boolean }) {
  const [text, setText] = useState(start);
  const { busy, error, run } = useAction();
  const send = async () => { if (text.trim() && await run(() => onSave(text.trim()))) { setText(''); onDone?.(); } };
  return (
    <form onSubmit={submit(send)}>
      <SpoilerInput label={label} rows={2} max={500} value={text} onChange={setText}>
        <span>{cancel && <button type="button" className="quiet" onClick={onDone}>Cancel</button>}<button disabled={busy || !text.trim()}>{save}</button></span>
      </SpoilerInput>
      <Problem>{error}</Problem>
    </form>
  );
}
