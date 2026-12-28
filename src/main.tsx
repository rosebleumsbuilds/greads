import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, MemoryRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-ext-500.css';
import '@fontsource/baloo-2/latin-ext-700.css';
import '@fontsource/grandstander/latin-800.css';
import '@fontsource/grandstander/latin-ext-800.css';
import './style.css';
import logo from './assets/logo.webp';
import backend from '#backend';
import type { Account, Me, Profile, Session } from './backend/types';
import { Avatar, ClubContext, Problem, forgetAvatar, useLive } from './ui';
import { FinishLink, SignIn, Waiting } from './pages/SignIn';
import { SessionForm, forgetPhotos, SessionPage, Sessions } from './pages/Sessions';
import { PromptPage } from './pages/Challenge';
import { BookshelfPage } from './pages/Bookshelf';
import { MapPage } from './pages/MapPage';
import { NextBookPage } from './pages/NextBook';
import { Talk, ThreadPage } from './pages/Talk';
import { EditProfile, MemberPage, Members } from './pages/Members';
import { Admin } from './pages/Admin';

function App() {
  const [me, setMe] = useState<Me | null | undefined>();
  const [link, setLink] = useState(() => backend.isSignInLink());
  useEffect(() => backend.watchMe(setMe), []);
  if (link) return <FinishLink onDone={() => { history.replaceState(null, '', '/'); setLink(false); }} />;
  if (me === undefined) return <p className="muted splash" role="status">Opening GReads…</p>;
  if (!me) return <SignIn />;
  if (me.account?.status !== 'approved') return <Waiting me={me} />;
  return <ClubApp key={me.uid} me={me} />;
}

const TABS: [string, string, string][] = [
  ['/', 'Sessions', 'M4 5h16v15H4zM4 10h16M8 2v5M16 2v5'],
  ['/next', 'Next book', 'M6 3h12v18l-6-5-6 5zM9 9l2 2 4-4'],
  ['/map', 'Map', 'M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12zM12 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6'],
  ['/talk', 'Talk', 'M4 4h16v12H11l-5 5v-5H4z'],
  ['/members', 'Members', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-5 3-7 7-7s7 2 7 7M16 3.5a4 4 0 0 1 0 7M18 14c3 1 4 3 4 7'],
];

function ClubApp({ me }: { me: Me }) {
  const isLeader = me.account!.role === 'admin';
  const profiles = useLive<Profile[]>((cb, err) => backend.watchProfiles(cb, err), []);
  const sessions = useLive<Session[]>((cb, err) => backend.watchSessions(cb, err), []);
  const accounts = useLive<Account[]>((cb, err) => (isLeader ? backend.watchAccounts(cb, err) : () => {}), [isLeader]);
  const byId = useMemo(() => new Map(profiles.value?.map((p) => [p.uid, p])), [profiles.value]);
  const waiting = accounts.value?.filter((a) => a.status === 'pending').length ?? 0;
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); // newer browsers return a promise here, which React would take for a cleanup
  useEffect(() => () => { forgetAvatar(); forgetPhotos(); }, []);
  const error = profiles.error ?? sessions.error ?? null;

  return (
    <ClubContext.Provider value={{ me, isLeader, profiles: profiles.value ?? null, sessions: sessions.value ?? null, byId, error }}>
      <header className="top">
        <Link to="/" className="logo"><img src={logo} alt="GReads" width={712} height={240} /></Link>
        <nav aria-label="Main">{TABS.map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{label}</NavLink>)}</nav>
        {isLeader && <NavLink to="/admin" className="desk">Leader{waiting > 0 && <b aria-label={`${waiting} waiting for approval`}>{waiting}</b>}</NavLink>}
        <Link to={`/members/${me.uid}`} aria-label="My profile"><Avatar profile={byId.get(me.uid)} size={36} /></Link>
      </header>
      <main>
        <Problem>{error}</Problem>
        <Routes>
          <Route path="/" element={<Sessions />} />
          <Route path="/sessions/:id" element={<SessionPage />} />
          {isLeader && <><Route path="/sessions/new" element={<SessionForm />} /><Route path="/sessions/:id/edit" element={<SessionForm />} /><Route path="/admin" element={<Admin accounts={accounts.value} error={accounts.error} />} /></>}
          <Route path="/shelf" element={<BookshelfPage />} />
          <Route path="/challenge/:id" element={<PromptPage />} />
          <Route path="/next" element={<NextBookPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/talk" element={<Talk />} />
          <Route path="/talk/:id" element={<ThreadPage />} />
          <Route path="/members" element={<Members />} />
          <Route path="/members/:uid" element={<MemberPage />} />
          <Route path="/me" element={<EditProfile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </ClubContext.Provider>
  );
}

function Preview() {
  const [who, setWho] = useState<'leader' | 'member' | 'visitor'>('leader');
  return (
    <div className="preview-bar">
      <span>Preview with made-up members. Nothing is saved.</span>
      <label>View as <select value={who} onChange={async (e) => { const v = e.target.value as typeof who; setWho(v); (await import('./backend/demo')).viewAs(v); }}>
        <option value="leader">Leader</option><option value="member">Member</option><option value="visitor">New visitor</option></select></label>
    </div>
  );
}

const demo = !!import.meta.env.VITE_DEMO;
const Router = demo ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('root')!).render(<StrictMode>{demo && <Preview />}<Router><App /></Router></StrictMode>);
