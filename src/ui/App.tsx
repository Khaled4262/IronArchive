import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AddSessionContext, type Incoming } from './addSession';
import { useData } from './data';
import { HomePage } from './HomePage';
import { readImport, readText } from './readImport';
import { Search } from './Search';
import { SessionPage } from './SessionPage';
import { Shell } from './Shell';
import { useToast } from './toast';
import { useGymRules } from './useGymRules';

const BodyWeights = lazy(() => import('./BodyWeights'));
const BodyMeasurements = lazy(() => import('./BodyMeasurements'));
const SessionsPage = lazy(() => import('./SessionsPage'));
const LiftPage = lazy(() => import('./LiftPage'));
const RecapPage = lazy(() => import('./RecapPage'));
const ImportPage = lazy(() => import('./ImportPage'));
const ExercisesPage = lazy(() => import('./ExercisesPage'));
const SettingsPage = lazy(() => import('./SettingsPage'));
const QuestionsPage = lazy(() => import('./QuestionsPage'));

export function App() {
  const { settings } = useData();
  useGymRules();
  const { pathname, key } = useLocation();
  const [searching, setSearching] = useState(false);
  const [incoming, setIncoming] = useState<Incoming>();
  const navigate = useNavigate();
  const toast = useToast();
  const { state } = useLocation() as { state: { incoming?: boolean } | null };
  const addSession = useCallback(
    async (what: { text: string } | { file: File }) => {
      const next: Incoming =
        'file' in what
          ? { name: what.file.name, read: await readImport(what.file) }
          : { read: readText(what.text) };
      setIncoming(next);
      await navigate('/import', { state: { incoming: true } });
    },
    [navigate],
  );
  useEffect(() => {
    // Saves run on their own, so one that fails ends up here. Each is all or nothing.
    const failed = () => toast('Something went wrong, so nothing was saved');
    window.addEventListener('unhandledrejection', failed);
    return () => window.removeEventListener('unhandledrejection', failed);
  }, [toast]);
  useEffect(() => {
    const light = matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const system = light.matches ? 'light' : 'dark';
      document.documentElement.dataset.theme = settings.theme === 'system' ? system : settings.theme;
    };
    apply();
    light.addEventListener('change', apply);
    return () => light.removeEventListener('change', apply);
  }, [settings.theme]);
  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) setSearching(true);
    };
    document.addEventListener('keydown', open);
    return () => document.removeEventListener('keydown', open);
  }, []);
  useEffect(() => {
    // Newer browsers return a promise here, which an effect must not return.
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    // Pasting anywhere outside a field opens the import screen with that text.
    const paste = (e: ClipboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, textarea, select, dialog')) return;
      const text = e.clipboardData?.getData('text/plain').trim();
      if (text) void addSession({ text });
    };
    // Without this the browser would leave the app and show the file.
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && !document.querySelector('dialog[open]')) void addSession({ file });
    };
    document.addEventListener('paste', paste);
    document.addEventListener('dragover', over);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('paste', paste);
      document.removeEventListener('dragover', over);
      document.removeEventListener('drop', drop);
    };
  }, [addSession]);

  return (
    <AddSessionContext value={(what) => void addSession(what)}>
      <Shell onSearch={() => setSearching(true)} />
      <main className="pl-(--left)">
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<HomePage onSearch={() => setSearching(true)} />} />
            <Route path="/body" element={<BodyWeights />} />
            <Route path="/measurements" element={<BodyMeasurements />} />
            <Route path="/sessions" element={<SessionsPage />} />
            <Route path="/sessions/:id" element={<SessionPage />} />
            <Route path="/lifts" element={<ExercisesPage />} />
            <Route path="/lifts/:id" element={<LiftPage />} />
            <Route path="/recap" element={<RecapPage />} />
            <Route
              path="/import"
              element={
                state?.incoming && incoming ? (
                  <ImportPage key={key} incoming={incoming} />
                ) : (
                  <Navigate to="/settings" replace />
                )
              }
            />
            <Route path="/questions" element={<QuestionsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      {searching && <Search onClose={() => setSearching(false)} />}
    </AddSessionContext>
  );
}
