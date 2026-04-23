import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';

// ─── Secure store ──────────────────────────────────────────────────────────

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
  | 'calendarDefaultContext';

export async function saveToSecureStore(key: TSecureStoreKey, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

export async function getFromSecureStore(key: TSecureStoreKey): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

export async function deleteFromSecureStore(key: TSecureStoreKey): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}

export async function clearSecureStore(): Promise<void> {
  const keys: TSecureStoreKey[] = [
    'userEmail',
    'userID',
    'userFirstName',
    'userLastName',
    'userToken',
    'expoPushToken',
  ];
  for (const k of keys) {
    await SecureStore.deleteItemAsync(k);
  }
}

// ─── HTTP helpers ──────────────────────────────────────────────────────────

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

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
  const json = await res.json();
  if (!res.ok) {
    const message = json?.detail ?? json?.error ?? json?.message ?? `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return json as T;
}

export async function get<T = unknown>(path: string): Promise<T> {
  const headers = await getHeaders();
  const res = await fetch(`${API_URL}${path}`, { method: 'GET', headers });
  return handleResponse<T>(res);
}

export async function post<T = unknown>(path: string, data: unknown, includeAuth = true): Promise<T> {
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
