const ENV = {
  production: 'https://adam.geoffreynyaga.com',
  local: 'http://192.168.100.14:8000',
  emulator: 'http://10.0.2.2:8000',
};

// Switch this to 'local' or 'emulator' during development
export const BASE_URL = ENV.local;
export const API_URL = BASE_URL;
