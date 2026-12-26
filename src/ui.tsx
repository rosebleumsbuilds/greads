import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import backend, { errorText } from '#backend';
import type { Me, Profile, Session } from './backend/types';

// ------------------------------------------------------------- shared member data

export interface Club { me: Me; isLeader: boolean; profiles: Profile[] | null; sessions: Session[] | null; byId: Map<string, Profile>; error: string | null }
export const ClubContext = createContext<Club>(null!);
export const useClub = () => useContext(ClubContext);

/** Subscribes to live data, restarting only when `deps` change. */
export function useLive<T>(start: (cb: (v: T) => void, onError: (e: Error) => void) => () => void, deps: unknown[]) {
  const [state, set] = useState<{ value?: T; error?: string }>({});
  useEffect(() => {
    set({});
    return start((value) => set({ value }), (e) => set({ error: errorText(e) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** Runs an action, exposing whether it is busy and what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await action(); return true; }
    catch (e) { console.error(e); setError(errorText(e)); return false; }
    finally { setBusy(false); }
  }, []);
  return { busy, error, run, setError };
}

// ------------------------------------------------------------------ dates

const fmt = (ms: number, timeZone: string | undefined, o: Intl.DateTimeFormatOptions) => {
  try { return new Intl.DateTimeFormat(undefined, { ...o, timeZone }).format(ms); }
  catch { return new Intl.DateTimeFormat(undefined, o).format(ms); }
};
export const monthOf = (s: Session) => fmt(s.startsAt, s.timeZone, { month: 'long', year: 'numeric' });
export const dateOf = (s: Session) => fmt(s.startsAt, s.timeZone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const timeOf = (s: Session) =>
  `${fmt(s.startsAt, s.timeZone, { hour: 'numeric', minute: '2-digit' })} to ${fmt(s.endsAt, s.timeZone, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`;
export const shortDate = (s: Session) => fmt(s.startsAt, s.timeZone, { weekday: 'short', day: 'numeric', month: 'short' });
export function ago(ms: number) {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} hr ago`;
  if (mins < 60 * 24 * 7) { const d = Math.round(mins / 1440); return `${d} day${d > 1 ? 's' : ''} ago`; }
  return fmt(ms, undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// ------------------------------------------------------------------ pieces

// Felt colours: background, cut-out.
const COVERS = [['#a94c31', '#ffe9c4'], ['#83ced1', '#5f1f2b'], ['#235f86', '#ffe3b0'], ['#782c39', '#ffd0b5'], ['#875020', '#ffe9c4'], ['#5a5a24', '#ffe9a8']];
const hash = (t: string) => [...t.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A felt book: each title always gets the same colours and cut-outs. */
export function Cover({ title, author, size = 'm' }: { title: string; author?: string; size?: 's' | 'm' | 'l' }) {
  const h = hash(title);
  const [bg, fg] = COVERS[h % COVERS.length];
  const art = (h >>> 4) % 5;
  return (
    <div className={`cover felt ${size}${title.length > 26 ? ' long' : ''}`} style={{ background: bg, color: fg }} aria-hidden="true">
      <svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMax slice" fill="currentColor">
        {art === 0 && <><circle cx="50" cy="34" r="20" /><path d="M0 48q14-9 27 0t27 0 27 0 27 0v20H0z" opacity=".55" /><path d="m84 8 2 5 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1zM14 12l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" /></>}
        {art === 1 && <><path d="M0 60 30 14 60 60z" /><path d="M42 60 74 24 106 60z" opacity=".6" /><path d="m30 14 8 13-8-3-8 3z" fill="#fffaf0" /></>}
        {art === 2 && [0, 1, 2, 3, 4].map((i) => <path key={i} d={`M0 ${14 + i * 11}q12.500-10 25 0t25 0 25 0 25 0`} fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray={i % 2 ? '5 3' : undefined} />)}
        {art === 3 && <><path d="M22 60V34l28-22 28 22v26z" /><path d="M42 60V44h16v16z" fill={bg} /><circle cx="50" cy="31" r="5" fill={bg} /></>}
        {art === 4 && <><path d="M18 62V36a32 28 0 0 1 64 0v26z" /><g fill="#fffaf0"><circle cx="39" cy="34" r="8" /><circle cx="61" cy="34" r="8" /></g><g fill="#15333f"><circle cx="41" cy="36" r="4" /><circle cx="59" cy="36" r="4" /></g><path d="M40 50q10 7 20 0" fill="none" stroke={bg} strokeWidth="3" strokeLinecap="round" /></>}
      </svg>
      {size !== 's' && <><strong>{title}</strong>{author && <span>{author}</span>}</>}
    </div>
  );
}

/** The ten clay characters made by art/characters.py. Anyone without a photo gets one of them. */
export const CAST = Object.values(import.meta.glob<string>('./assets/characters/*.webp', { eager: true, import: 'default', query: '?url' }));
export const CAST_NAMES = ['Reader in a red hood', 'Kid with a flick of hair', 'Reader in a flower crown', 'Grandmother with tea', 'Reader with headphones', 'Reader in an aqua headscarf', 'Seed sprite', 'Bear in a bobble hat', 'Ghost with a star', 'Kid in a frog hat'];

const avatars = new Map<string, Promise<string | null>>();
const avatarListeners = new Set<() => void>();
export function forgetAvatar(uid?: string) { if (uid) avatars.delete(uid); else avatars.clear(); avatarListeners.forEach((f) => f()); }

export function Avatar({ profile, size = 40 }: { profile?: Profile; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const uid = profile?.uid;
  useEffect(() => {
    let live = true;
    const load = () => {
      if (!uid) return setSrc(null);
      if (!avatars.has(uid)) avatars.set(uid, backend.getAvatar(uid).catch(() => { avatars.delete(uid); return null; }));
      void avatars.get(uid)!.then((v) => { if (live) setSrc(v); });
    };
    load();
    avatarListeners.add(load);
    return () => { live = false; avatarListeners.delete(load); };
  }, [uid]);
  return <img className="avatar" src={src ?? CAST[hash(uid ?? '?') % CAST.length]} alt="" style={{ width: size, height: size }} />;
}

export function Author({ uid }: { uid: string | null }) {
  const { byId } = useClub();
  const p = uid ? byId.get(uid) : undefined;
  return p ? <Link className="author" to={`/members/${p.uid}`}>{p.displayName}</Link> : <span className="author">Former member</span>;
}

export const Problem = ({ children }: { children: ReactNode }) => (children ? <p className="problem" role="alert">{children}</p> : null);
export const Loading = () => <p className="muted" role="status">Loading…</p>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

/** Asks in place before something that can't be undone. */
export function Confirm({ label, question, yes, onYes, className = 'quiet' }: { label: string; question: string; yes: string; onYes: () => Promise<unknown>; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const { busy, error, run } = useAction();
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog ref={ref} onClose={() => setOpen(false)}>
          <p>{question}</p>
          <Problem>{error}</Problem>
          <div className="row">
            <button type="button" disabled={busy} onClick={async () => { if (await run(onYes)) ref.current?.close(); }}>{yes}</button>
            <button type="button" className="quiet" onClick={() => ref.current?.close()}>Keep it</button>
          </div>
        </dialog>
      )}
    </>
  );
}

export const submit = (f: () => unknown) => (e: FormEvent) => { e.preventDefault(); void f(); };

/** Shrinks a photo in the browser and drops its hidden details, such as where it was taken. */
export async function toJpeg(file: File | HTMLImageElement, maxSide: number, maxChars: number, square = false): Promise<string> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('unreadable'); });
  const side = Math.min(image.width, image.height);
  const [w, h] = square ? [side, side] : [image.width, image.height];
  let scale = Math.min(1, maxSide / Math.max(w, h));
  for (;;) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= maxChars) return url;
    }
    scale *= 0.75;
  }
}
