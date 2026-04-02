import { Route, Routes, Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AppLayout } from '@/components/layout/AppLayout';

import { WarRoom } from '@/pages/WarRoom';
import { Tasks } from '@/pages/Tasks';
import { Focus } from '@/pages/Focus';
import { People } from '@/pages/People';
import { Metrics } from '@/pages/Metrics';
import { Notes } from '@/pages/Notes';
import { Settings } from '@/pages/Settings';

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
        <Route path="focus/" element={<Focus />} />
        <Route path="people/" element={<People />} />
        <Route path="metrics/" element={<Metrics />} />
        <Route path="notes/" element={<Notes />} />
        <Route path="settings/" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/ui" replace />} />
    </Routes>
  );
}

export default RoutesApp;
