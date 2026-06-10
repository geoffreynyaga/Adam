import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { getFromSecureStore } from '@/api/utils';
import { getLoggedIn } from '@/lib/authState';
import { ValidateStoredSessionAPI } from '@/api/accounts';
import { Colors } from '@/constants/theme';

export default function IndexRoute() {
  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    // userToken can exist while signed out (kept for Siri capture), so the
    // isLoggedIn flag is what decides whether to enter the app.
    const [token, loggedIn] = await Promise.all([
      getFromSecureStore('userToken'),
      getLoggedIn(),
    ]);
    if (token && loggedIn) {
      const isSessionValid = await ValidateStoredSessionAPI();
      router.replace(isSessionValid ? '/(tabs)' : '/(auth)/login');
    } else {
      router.replace('/(auth)/login');
    }
  }

  return <View style={{ flex: 1, backgroundColor: Colors.surface }} />;
}
