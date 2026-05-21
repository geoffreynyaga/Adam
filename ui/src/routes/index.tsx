import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '@/components/layout/AppLayout';
import { WarRoom } from '@/pages/WarRoom';
import { useAuth } from '@/context/AuthContext';

const Calendar = lazy(() => import('@/pages/Calendar').then(m => ({ default: m.Calendar })));
const Finance = lazy(() => import('@/pages/Finance').then(m => ({ default: m.Finance })));
const Focus = lazy(() => import('@/pages/Focus').then(m => ({ default: m.Focus })));
const GitHub = lazy(() => import('@/pages/GitHub').then(m => ({ default: m.GitHub })));
const Metrics = lazy(() => import('@/pages/Metrics').then(m => ({ default: m.Metrics })));
const Notes = lazy(() => import('@/pages/Notes').then(m => ({ default: m.Notes })));
const People = lazy(() => import('@/pages/People').then(m => ({ default: m.People })));
const Projects = lazy(() => import('@/pages/Projects').then(m => ({ default: m.Projects })));
const Reports = lazy(() => import('@/pages/Reports').then(m => ({ default: m.Reports })));
const SessionComplete = lazy(() => import('@/pages/Focus/SessionComplete').then(m => ({ default: m.SessionComplete })));
const Settings = lazy(() => import('@/pages/Settings').then(m => ({ default: m.Settings })));
const Singularity = lazy(() => import('@/pages/Singularity').then(m => ({ default: m.Singularity })));
const Suggestions = lazy(() => import('@/pages/Suggestions').then(m => ({ default: m.Suggestions })));
const Tasks = lazy(() => import('@/pages/Tasks').then(m => ({ default: m.Tasks })));
const TimerActive = lazy(() => import('@/pages/Focus/TimerActive').then(m => ({ default: m.TimerActive })));
const VillainSelection = lazy(() => import('@/pages/Focus/VillainSelection').then(m => ({ default: m.VillainSelection })));

function RouteFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-sm text-stone-400">
      Loading...
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuth();
  if (!isAuthenticated) {
    // Redirect to Django login page — not a React route
    window.location.href = '/accounts/login/?next=' + window.location.pathname;
    return null;
  }
  return <>{children}</>;
}

function RoutesApp() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/ui"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<WarRoom />} />
          <Route path="tasks/" element={<Tasks />} />
          <Route path="projects/" element={<Projects />} />
          <Route path="calendar/" element={<Calendar />} />
          <Route path="focus/" element={<Focus />}>
            <Route index element={<VillainSelection />} />
            <Route path="session/" element={<TimerActive />} />
            <Route path="complete/" element={<SessionComplete />} />
          </Route>
          <Route path="github/" element={<GitHub />} />
          <Route path="people/" element={<People />} />
          <Route path="metrics/" element={<Metrics />} />
          <Route path="reports/" element={<Reports />} />
          <Route path="notes/" element={<Notes />} />
          <Route path="settings/" element={<Settings />} />
          <Route path="finance/" element={<Finance />} />
          <Route path="suggestions/" element={<Suggestions />} />
          <Route path="singularity/" element={<Singularity />} />
        </Route>


        <Route path="*" element={<Navigate to="/ui" replace />} />
      </Routes>
    </Suspense>
  );
}

export default RoutesApp;
