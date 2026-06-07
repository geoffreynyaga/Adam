import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { getFromSecureStore } from '@/api/utils';
import { ValidateStoredSessionAPI } from '@/api/accounts';
import { Colors } from '@/constants/theme';

export default function IndexRoute() {
  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    const token = await getFromSecureStore('userToken');
    if (token) {
      const isSessionValid = await ValidateStoredSessionAPI();
      router.replace(isSessionValid ? '/(tabs)' : '/(auth)/login');
    } else {
      router.replace('/(auth)/login');
    }
  }

  return <View style={{ flex: 1, backgroundColor: Colors.surface }} />;
}
