const ENV = {
  production: 'https://adam.geoffreynyaga.com',
  local: 'http://192.168.100.15:8000',
  emulator: 'http://10.0.2.2:8000',
};

// Set EXPO_PUBLIC_API_URL in NATIVE/.env for local device testing.
// Falls back to production so installed builds still work without local env.
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || ENV.production;
export const API_URL = BASE_URL;
