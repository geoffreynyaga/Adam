import React from 'react';
import { AuthContext } from '@/context/AuthContext';
import RoutesApp from './routes';

const isAuthenticated: boolean =
  (window.djangoAuthenticated || 'false') === 'true';

function App() {
  return (
    <AuthContext.Provider value={isAuthenticated}>
      <RoutesApp />
    </AuthContext.Provider>
  );
}

export default App;
