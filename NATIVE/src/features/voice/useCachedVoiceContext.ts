import { useEffect } from 'react';

import { CacheVoiceContextAPI } from '@/api/contexts';
import { getFromSecureStore } from '@/api/utils';

export function useCachedVoiceContext() {
  useEffect(() => {
    let cancelled = false;

    async function cacheVoiceContext() {
      const token = await getFromSecureStore('userToken');
      if (!token) return;

      try {
        await CacheVoiceContextAPI();
        if (cancelled) return;
      } catch {
        // Voice capture still works without this cache; the backend will infer.
      }
    }

    cacheVoiceContext();

    return () => {
      cancelled = true;
    };
  }, []);
}
