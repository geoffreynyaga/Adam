import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from './config';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// ─── Secure store with AsyncStorage fallback ───────────────────────────────
// expo-secure-store requires a native dev/production build.
// In Expo Go it is not available, so we fall back to AsyncStorage.
// In a dev/production build the SecureStore module loads normally.

let SecureStore: typeof import('expo-secure-store') | null = null;
try {
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

export type TSecureStoreKey =
  | 'userEmail'
  | 'userID'
  | 'userFirstName'
  | 'userLastName'
  | 'userToken'
  | 'expoPushToken'
  | 'pulseSeenAt'
  | 'calendarPicked'
  | 'calendarIds'
  | 'calendarDefaultContext'
  | 'defaultJobContextSlug'
  | 'jobContextOptions'
  | 'biometricLockEnabled'
  | 'financePin'
  | 'isLoggedIn'
  | 'taskCaptureOutbox'
  | 'financeCaptureOutbox'
  | 'voiceTaskCapturePending'
  | 'voiceFinanceCapturePending';

export async function saveToSecureStore(key: TSecureStoreKey, value: string): Promise<void> {
  if (SecureStore) {
    await SecureStore.setItemAsync(key, value);
  } else {
    await AsyncStorage.setItem(key, value);
  }
}

export async function getFromSecureStore(key: TSecureStoreKey): Promise<string | null> {
  if (SecureStore) {
    return SecureStore.getItemAsync(key);
  }
  return AsyncStorage.getItem(key);
}

export async function deleteFromSecureStore(key: TSecureStoreKey): Promise<void> {
  if (SecureStore) {
    await SecureStore.deleteItemAsync(key);
  } else {
    await AsyncStorage.removeItem(key);
  }
}

export async function clearSecureStore(): Promise<void> {
  const keys: TSecureStoreKey[] = [
    'userEmail',
    'userID',
    'userFirstName',
    'userLastName',
    'userToken',
    'expoPushToken',
    'defaultJobContextSlug',
    'jobContextOptions',
    'isLoggedIn',
  ];
  for (const k of keys) {
    await deleteFromSecureStore(k);
  }
}

// ─── HTTP helpers ──────────────────────────────────────────────────────────

async function getHeaders(includeAuth = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (includeAuth) {
    const token = await getFromSecureStore('userToken');
    if (token) headers['Authorization'] = `Token ${token}`;
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) return null as T;
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(res.status, `Request failed (${res.status})`);
  }
  const json = await res.json();
  if (!res.ok) {
    const message =
      json?.detail ?? json?.error ?? json?.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return json as T;
}

export function isAuthError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 401 || error.status === 403;
  }

  if (error instanceof Error) {
    const normalized = error.message.trim().toLowerCase();
    return normalized.includes('invalid token') || normalized.includes('authentication credentials');
  }

  return false;
}

export async function get<T = unknown>(path: string): Promise<T> {
  const headers = await getHeaders();
  const res = await fetch(`${API_URL}${path}`, { method: 'GET', headers });
  return handleResponse<T>(res);
}

export async function post<T = unknown>(
  path: string,
  data: unknown,
  includeAuth = true
): Promise<T> {
  const headers = await getHeaders(includeAuth);
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  return handleResponse<T>(res);
}

export async function patch<T = unknown>(path: string, data: unknown): Promise<T> {
  const headers = await getHeaders();
  const res = await fetch(`${API_URL}${path}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(data),
  });
  return handleResponse<T>(res);
}

export async function del<T = unknown>(path: string): Promise<T> {
  const headers = await getHeaders();
  const res = await fetch(`${API_URL}${path}`, { method: 'DELETE', headers });
  return handleResponse<T>(res);
}
