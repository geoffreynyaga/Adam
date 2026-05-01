import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '@/components/layout/AppLayout';
import { Calendar } from '@/pages/Calendar';
import { Finance } from '@/pages/Finance';
import { Focus } from '@/pages/Focus';
import { GitHub } from '@/pages/GitHub';
import { Metrics } from '@/pages/Metrics';
import { Notes } from '@/pages/Notes';
import { People } from '@/pages/People';
import { Reports } from '@/pages/Reports';
import { SessionComplete } from '@/pages/Focus/SessionComplete';
import { Settings } from '@/pages/Settings';
import { Singularity } from '@/pages/Singularity';
import { Suggestions } from '@/pages/Suggestions';
import { Tasks } from '@/pages/Tasks';
import { TimerActive } from '@/pages/Focus/TimerActive';
import { VillainSelection } from '@/pages/Focus/VillainSelection';
import { WarRoom } from '@/pages/WarRoom';
import { useAuth } from '@/context/AuthContext';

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
  );
}

export default RoutesApp;
