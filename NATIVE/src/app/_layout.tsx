import * as SplashScreen from 'expo-splash-screen';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useFonts } from 'expo-font';
import { VoiceProvider, useVoiceContext } from '@/features/voice/VoiceContext';
import { VoiceDrawer } from '@/features/voice/VoiceDrawer';
import { FinanceVoiceDrawer } from '@/features/voice/FinanceVoiceDrawer';
import { useCachedVoiceContext } from '@/features/voice/useCachedVoiceContext';
import { TodayTasksWidgetSync } from '@/features/widgets/TodayTasksWidgetSync';

SplashScreen.preventAutoHideAsync();

function RootFinanceVoiceDrawer() {
  const { showFinanceVoice, dismissFinanceVoice, financePrefill } = useVoiceContext();
  return (
    <FinanceVoiceDrawer
      visible={showFinanceVoice}
      onClose={dismissFinanceVoice}
      prefillText={financePrefill}
    />
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export default function RootLayout() {
  useCachedVoiceContext();

  const [fontsLoaded, fontError] = useFonts({
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TodayTasksWidgetSync />
      <VoiceProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="notifications" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" />
        </Stack>
        <VoiceDrawer />
        <RootFinanceVoiceDrawer />
        <StatusBar style="dark" />
      </VoiceProvider>
    </QueryClientProvider>
  );
}
