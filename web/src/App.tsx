import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { SessionProvider, useSession } from './lib/session';
import { BottomNav, Spinner } from './ui';
import Home, { startList } from './pages/Home';
import { errText } from './lib/api';
import { takePicked } from './lib/search';

const TemplatePreview = lazy(() => import('./pages/TemplatePreview'));
const Editor = lazy(() => import('./pages/Editor'));
const StylePage = lazy(() => import('./pages/Style'));
const Ship = lazy(() => import('./pages/Ship'));
const ListPage = lazy(() => import('./pages/ListPage'));
const Profile = lazy(() => import('./pages/Profile'));
const Explore = lazy(() => import('./pages/Explore'));
const SignIn = lazy(() => import('./pages/SignIn'));
const Setup = lazy(() => import('./pages/Setup'));
const Admin = lazy(() => import('./pages/Admin'));

/** Pages that need you signed in (and with a handle) send you through sign-in and back. */
export function Gate({ children, members = false }: { children: ReactNode; members?: boolean }) {
  const { me, loading } = useSession();
  const loc = useLocation();
  if (loading) return <Spinner />;
  const next = encodeURIComponent(loc.pathname + loc.search);
  // guests can make and edit lists; members-only pages (admin) need a real account
  if (!me || (members && me.guest)) return <Navigate to={`/signin?next=${next}`} replace />;
  if (!me.guest && !me.handle) return <Navigate to={`/setup?next=${next}`} replace />;
  return <>{children}</>;
}

/** After sign-in: turns the picks made while signed out into a list, then opens it. */
function Start() {
  const nav = useNavigate();
  const { toast } = useSession();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const items = takePicked();
    if (!items.length) { nav('/', { replace: true }); return; }
    startList(items).then(l => { sessionStorage.removeItem('lg_tray'); nav(`/edit/${l.id}`, { replace: true }); })
      .catch(e => { toast(errText(e)); nav('/', { replace: true }); });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return <Spinner label="Making your list" />;
}

function OldFormLink() { const { id } = useParams(); return <Navigate to={`/templates/${id}`} replace />; }

/** /@handle and /@handle/list — anything else at the top level is not a page. */
function At({ list }: { list?: boolean }) {
  const { at } = useParams();
  if (!at?.startsWith('@')) return <NotFound />;
  return list ? <ListPage handle={at.slice(1)} /> : <Profile handle={at.slice(1)} />;
}

function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-display text-[64px] leading-none">404</p>
        <p className="mt-2 font-serif text-[26px] italic text-mute">nothing on this list.</p>
        <a href="/" className="mt-6 inline-flex h-12 items-center rounded-full bg-paper px-6 font-bold text-ink">Back home</a>
      </div>
    </div>
  );
}

function Shell() {
  const { me } = useSession();
  const loc = useLocation();
  const nav = /^\/($|explore$|@[^/]+$)/.test(loc.pathname);
  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-ink">
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/start" element={<Gate><Start /></Gate>} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/templates/:id" element={<TemplatePreview />} />
          <Route path="/forms/:id" element={<OldFormLink />} />
          <Route path="/edit/:id" element={<Gate><Editor /></Gate>} />
          <Route path="/edit/:id/style" element={<Gate><StylePage /></Gate>} />
          <Route path="/edit/:id/share" element={<Gate><Ship /></Gate>} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/admin" element={<Gate members><Admin /></Gate>} />
          <Route path="/:at" element={<At />} />
          <Route path="/:at/:slug" element={<At list />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {nav && <BottomNav handle={me?.handle ?? null} />}
    </div>
  );
}

export default function App() {
  return <BrowserRouter><SessionProvider><Shell /></SessionProvider></BrowserRouter>;
}
