import { useEffect, useState } from 'react';
import backend from '#backend';
import type { Me } from '../backend/types';
import { Field, Problem, submit, useAction } from '../ui';

type Mode = 'signin' | 'register' | 'link' | 'forgot' | 'sent-link' | 'sent-reset';

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div className="gate">
      <div className="gate-art">
        <Shelf />
        <h1>GReads</h1>
        <p>One book a month, a good cafe, and people to talk about it with.</p>
      </div>
      <main className="gate-form">{children}</main>
    </div>
  );
}

const Shelf = () => (
  <svg viewBox="0 0 400 150" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    {[[10, 30, 104, '#d6215b'], [42, 24, 122, '#2c1338'], [68, 38, 92, '#1f7a70'], [108, 20, 130, '#ef6a32'], [130, 32, 110, '#fff'], [250, 26, 118, '#3b56c4'], [278, 34, 98, '#d6215b'], [314, 22, 126, '#2c1338'], [338, 40, 106, '#ef6a32']].map(
      ([x, w, h, fill]) => <g key={x}><rect x={x} y={142 - +h} width={w} height={h} fill={fill as string} /><rect x={x} y={160 - +h} width={w} height="5" fill="#ffcf33" opacity=".8" /></g>)}
    <g transform="rotate(16 190 142)"><rect x="176" y="30" width="28" height="112" fill="#7a2e8e" /><rect x="176" y="48" width="28" height="5" fill="#ffcf33" /></g>
    <rect x="0" y="142" width="400" height="8" fill="#2c1338" />
  </svg>
);

export function SignIn() {
  const [mode, setMode] = useState<Mode>('signin');
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const { busy, error, run, setError } = useAction();
  const go = (m: Mode) => { setError(null); setMode(m); };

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
    <Gate>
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
          <p className="switch">New here? <button type="button" onClick={() => go('register')}>Ask to join</button></p>
        </form>
      )}
      {mode === 'register' && (
        <form onSubmit={submit(() => run(() => backend.register({ email, username, displayName: displayName.trim(), password })))}>
          <h2>Ask to join</h2>
          <p className="muted">You’ll verify your email, then the book club leader approves you.</p>
          <Field label="Your name"><input required maxLength={60} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></Field>
          <Field label="Username" hint="3 to 20 letters, numbers, dots or underscores">
            <input required pattern="[A-Za-z0-9_.]{3,20}" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <Field label="Email" hint="Session invites go here"><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" hint="At least 10 characters"><input required type="password" minLength={10} maxLength={200} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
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
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(me.name);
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
        <form onSubmit={submit(() => run(async () => { await backend.chooseUsername({ username, displayName: displayName.trim() }); }))}>
          <h2>Choose your username</h2>
          <p className="muted">Signed in as {me.email}. The book club leader approves you next.</p>
          <Field label="Your name"><input required maxLength={60} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></Field>
          <Field label="Username" hint="3 to 20 letters, numbers, dots or underscores">
            <input required pattern="[A-Za-z0-9_.]{3,20}" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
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
        : <><h2>You don’t have access</h2><p>This account isn’t a member of the book club. If that seems wrong, talk to the book club leader.</p></>}
      {leave}
    </Gate>
  );
}
