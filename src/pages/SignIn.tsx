import { useEffect, useRef, useState, type Ref } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import backend from '#backend';
import bar from '../assets/cafe/counter.webp';
import logo from '../assets/logo-full.webp';
import smallLogo from '../assets/logo.webp';
import { DeletedAndKept } from './Leave';
import { Welcome } from './Welcome';
import type { Me, NewMember } from '../backend/types';
import { QUESTIONS, USERNAME } from '../join';
import { GENRES } from './Members';
import { Confirm, Field, Problem, submit, useAction } from '../ui';

type Mode = 'signin' | 'register' | 'link' | 'forgot' | 'sent-link' | 'sent-reset';

function Gate({ children, formRef }: { children: React.ReactNode; formRef?: Ref<HTMLElement> }) {
  return (
    <div className="gate">
      <div className="gate-art cafe">
        <h1><img src={logo} alt="GReads" /></h1>
        <p className="marquee"><span>One book a month</span><span>One good cafe</span></p>
        <img src={bar} alt="" width={1380} height={644} />
      </div>
      <main ref={formRef} className="gate-form" tabIndex={-1}>{children}</main>
    </div>
  );
}

const Agree = () => (
  <label className="agree"><input required type="checkbox" /><span>I’ve read and accept the <Link to="/terms">Terms and Conditions</Link> and <Link to="/privacy">Privacy Policy</Link>.</span></label>
);

const EMPTY = { username: '', firstName: '', lastName: '', answers: { genre: '', book: '', hope: '' } };
type Joining = Omit<NewMember, 'acceptedTerms'>;
/** Spaces alone would get past the browser's own check. */
const tidy = (f: Joining): NewMember => ({
  username: f.username.trim(), firstName: f.firstName.trim(), lastName: f.lastName.trim(), acceptedTerms: true,
  answers: { genre: f.answers.genre.trim(), book: f.answers.book.trim(), hope: f.answers.hope.trim() },
});
interface Part { f: Joining; set: (f: Joining) => void }

const Names = ({ f, set }: Part) => (
  <>
    <div className="three">
      <Field label="First name"><input required maxLength={30} pattern=".*\S.*" autoComplete="given-name" value={f.firstName} onChange={(e) => set({ ...f, firstName: e.target.value })} /></Field>
      <Field label="Last name"><input required maxLength={29} pattern=".*\S.*" autoComplete="family-name" value={f.lastName} onChange={(e) => set({ ...f, lastName: e.target.value })} /></Field>
    </div>
    <Field label="Username" hint={USERNAME.hint}><input required pattern={USERNAME.pattern} title={USERNAME.hint} autoComplete="username" autoCapitalize="none" value={f.username} onChange={(e) => set({ ...f, username: e.target.value })} /></Field>
  </>
);

const Questions = ({ f, set }: Part) => (
  <fieldset className="questions">
    <legend>Tell us about you</legend>
    <p className="muted">Only the book club’s leaders see your answers.</p>
    {QUESTIONS.map(({ key, ask, max }) => {
      const input = { required: true, maxLength: max, value: f.answers[key], onChange: (e: { target: { value: string } }) => set({ ...f, answers: { ...f.answers, [key]: e.target.value } }) };
      return <Field key={key} label={ask}>{key === 'genre' ? <input list="join-genres" {...input} /> : <textarea rows={3} {...input} />}</Field>;
    })}
    <datalist id="join-genres">{GENRES.map((g) => <option key={g} value={g} />)}</datalist>
  </fieldset>
);

/** For members who joined before there were terms. Everyone else accepts them on the way in. */
export function AcceptTerms() {
  const { busy, error, run } = useAction();
  return (
    <Gate>
      <form onSubmit={submit(() => run(() => backend.acceptTerms()))}>
        <h2>Before you come in</h2>
        <p>GReads now has terms and a privacy policy. Please read and accept them to carry on. You only need to do this once.</p>
        <Agree />
        <Problem>{error}</Problem>
        <button className="wide" disabled={busy}>Accept and continue</button>
        <button type="button" className="quiet" onClick={() => backend.signOut()}>Sign out</button>
      </form>
    </Gate>
  );
}

export function SignIn() {
  const [mode, setMode] = useState<Mode>('signin');
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [joiner, setJoiner] = useState<Joining>(EMPTY);
  const { busy, error, run, setError } = useAction();
  const go = (m: Mode) => { setError(null); setMode(m); };
  const form = useRef<HTMLElement>(null);
  const joining = useRef(false);
  const nav = useNavigate();
  const looking = useLocation().pathname === '/shelf'; // members find their own Shelf Love at the same address
  const join = () => { go('register'); joining.current = true; if (looking) nav('/'); };
  useEffect(() => { if (looking) window.scrollTo(0, 0); }, [looking]);
  // Waits until the form has replaced the page the button was on.
  useEffect(() => {
    if (!joining.current || !form.current || mode !== 'register') return;
    joining.current = false;
    form.current.scrollIntoView(); form.current.focus({ preventScroll: true });
  }, [mode, looking]);

  if (looking) {
    return <><header className="top"><Link to="/" className="logo"><img src={smallLogo} alt="GReads" width={712} height={240} /></Link><Link to="/" className="desk">Sign in</Link></header><main><Welcome onJoin={join} /></main></>;
  }
  if (mode === 'sent-link' || mode === 'sent-reset') {
    return (
      <Gate>
        <h2>Check your email</h2>
        <p>{mode === 'sent-link' ? `We sent a sign-in link to ${email}. Open it on this device to come in.` : `If ${email} has an account, a link to set a new password is on its way.`}</p>
        <p className="muted">Nothing after a few minutes? Look in your spam folder.</p>
        <button className="quiet" onClick={() => go('signin')}>Back to sign in</button>
      </Gate>
    );
  }

  const google = <button type="button" className="outline wide" disabled={busy} onClick={() => run(() => backend.signInWithGoogle())}>Continue with Google</button>;

  return (
    <>
    <Gate formRef={form}>
      {mode === 'signin' && <div className="panel newcomer">
        <strong>New here?</strong>
        <div className="row"><button type="button" onClick={() => go('register')}>Ask to join</button><Link to="/shelf">See what we’ve read</Link></div>
      </div>}
      {mode === 'signin' && (
        <form onSubmit={submit(() => run(() => backend.signIn(who, password)))}>
          <h2>Sign in</h2>
          <Field label="Username or email"><input required autoComplete="username" autoCapitalize="none" value={who} onChange={(e) => setWho(e.target.value)} /></Field>
          <Field label="Password"><input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Problem>{error}</Problem>
          <button className="wide" disabled={busy}>Sign in</button>
          {google}
          <div className="links">
            <button type="button" onClick={() => go('link')}>Email me a sign-in link</button>
            <button type="button" onClick={() => go('forgot')}>Forgot password</button>
          </div>
        </form>
      )}
      {mode === 'register' && (
        <form onSubmit={submit(() => run(() => backend.register({ ...tidy(joiner), email, password })))}>
          <h2>Ask to join</h2>
          <p className="muted">You’ll verify your email, then the book club leader approves you.</p>
          <Names f={joiner} set={setJoiner} />
          <Field label="Email" hint="Session invites go here"><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" hint="At least 10 characters"><input required type="password" minLength={10} maxLength={200} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Questions f={joiner} set={setJoiner} />
          <Agree />
          <Problem>{error}</Problem>
          <button className="wide" disabled={busy}>Create account</button>
          <div className="links"><button type="button" onClick={() => go('link')}>Join by email link instead, without a password</button></div>
          {google}
          <p className="switch">Already a member? <button type="button" onClick={() => go('signin')}>Sign in</button></p>
        </form>
      )}
      {(mode === 'link' || mode === 'forgot') && (
        <form onSubmit={submit(async () => { if (await run(() => (mode === 'link' ? backend.sendSignInLink(email) : backend.resetPassword(email)))) go(mode === 'link' ? 'sent-link' : 'sent-reset'); })}>
          <h2>{mode === 'link' ? 'Sign in by email' : 'Set a new password'}</h2>
          <p className="muted">{mode === 'link' ? 'We’ll email you a link that signs you in. It works for new members too.' : 'We’ll email you a link to choose a new one.'}</p>
          <Field label="Email"><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Problem>{error}</Problem>
          <button className="wide" disabled={busy}>Send the link</button>
          <button type="button" className="quiet" onClick={() => go('signin')}>Back to sign in</button>
        </form>
      )}
    </Gate>
    {mode === 'signin' && <Welcome onJoin={join} />}
    </>
  );
}

export function FinishLink({ onDone }: { onDone: () => void }) {
  const [ask, setAsk] = useState(false);
  const [email, setEmail] = useState('');
  const { busy, error, run } = useAction();
  const finish = (typed?: string) => run(async () => { if (await backend.finishSignInLink(typed)) onDone(); else setAsk(true); });
  useEffect(() => { void finish(); /* runs once */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Gate>
      {ask ? (
        <form onSubmit={submit(() => finish(email))}>
          <h2>Confirm your email</h2>
          <p className="muted">You opened the link on a different device, so type the address it was sent to.</p>
          <Field label="Email"><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Problem>{error}</Problem>
          <button className="wide" disabled={busy}>Sign in</button>
        </form>
      ) : <><h2>Signing you in</h2><Problem>{error}</Problem></>}
      {error && <button className="quiet" onClick={onDone}>Back to sign in</button>}
    </Gate>
  );
}

/** Everything between signing in and being a member. */
export function Waiting({ me }: { me: Me }) {
  // Google gives one full name, so the last word is only a guess at the last name.
  const [joiner, setJoiner] = useState<Joining>(() => { const words = me.name.trim().split(/\s+/); const lastName = words.length > 1 ? words.pop()! : ''; return { ...EMPTY, firstName: words.join(' '), lastName }; });
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const status = me.account?.status;
  const leave = <button type="button" className="quiet" onClick={() => backend.signOut()}>Sign out</button>;

  // The link opens elsewhere, so notice by ourselves when it has been clicked.
  useEffect(() => {
    if (status !== 'unverified') return;
    const check = () => void backend.refresh().catch(() => {});
    check();
    const timer = setInterval(check, 5000);
    window.addEventListener('focus', check);
    return () => { clearInterval(timer); window.removeEventListener('focus', check); };
  }, [status]);

  if (!me.account) {
    return (
      <Gate>
        <form onSubmit={submit(() => run(() => backend.chooseUsername(tidy(joiner))))}>
          <h2>Ask to join</h2>
          <p className="muted">Signed in as {me.email}. The book club leader approves you next.</p>
          <Names f={joiner} set={setJoiner} />
          <Questions f={joiner} set={setJoiner} />
          <Agree />
          <Problem>{error}</Problem>
          <button className="wide" disabled={busy}>Ask to join</button>
          {leave}
        </form>
      </Gate>
    );
  }
  if (status === 'unverified') {
    return (
      <Gate>
        <h2>Verify your email</h2>
        <p>We sent a link to {me.email}. Click it, then come back here.</p>
        <p className="muted">Nothing after a few minutes? Look in your spam folder.</p>
        <Problem>{error}</Problem>
        <button className="wide" disabled={busy} onClick={() => run(() => backend.refresh())}>I’ve clicked it</button>
        <button className="quiet" disabled={busy || sent} onClick={async () => { if (await run(() => backend.resendVerification())) setSent(true); }}>{sent ? 'Sent again' : 'Send it again'}</button>
        {leave}
      </Gate>
    );
  }
  return (
    <Gate>
      {status === 'pending'
        ? <><h2>You’re on the list, {me.account.displayName}</h2><p>Your email is verified. The book club leader will approve you soon, and this page will open by itself when they do.</p></>
        : <>
          {me.account.leftAt ? <><h2>You’ve left the club</h2><p>Thanks for reading with us. To come back, ask the book club leader to let you in again.</p></>
            : <><h2>You don’t have access</h2><p>This account isn’t a member of the book club. If that seems wrong, talk to the book club leader.</p></>}
          {me.account.deletionRequestedAt
            ? <div className="panel"><p>You’ve asked for your data to be deleted. A leader will do it within 30 days of your request.</p><button className="outline" disabled={busy} onClick={() => run(() => backend.requestDeletion(true))}>Cancel the request</button></div>
            : <details className="panel"><summary>Ask for my data to be deleted</summary><DeletedAndKept left />
              <Confirm label="Ask to delete my data" className="" question="Ask a leader to delete your data? You can cancel until they’ve done it." yes="Ask to delete" onYes={() => backend.requestDeletion()} /></details>}
          <Problem>{error}</Problem></>}
      {leave}
    </Gate>
  );
}
