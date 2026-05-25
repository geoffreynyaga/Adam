import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from '@/context/AuthContext';
import { Toaster } from '@/components/ui/sonner';
import RoutesApp from './routes';

const isAuthenticated: boolean =
  (window.djangoAuthenticated || 'false') === 'true';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 min before background refetch
      retry: 1,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={isAuthenticated}>
        <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip">
          <RoutesApp />
        </div>
        <Toaster />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export default App;
