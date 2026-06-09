import { CacheVoiceContextAPI } from './contexts';
import {
  clearSecureStore,
  get,
  isAuthError,
  post,
  saveToSecureStore,
} from './utils';
import { setLoggedIn } from '@/lib/authState';

export interface LoginPayload {
  email: string;
  password: string;
  expo_push_token?: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: number;
    email: string;
    first_name: string;
    last_name: string;
  };
}

export const LoginAPI = async (data: LoginPayload): Promise<LoginResponse> => {
  const res = await post<LoginResponse>(`/api/accounts/login/`, data, false);
  await saveToSecureStore('userToken', res.token);
  await saveToSecureStore('userEmail', res.user.email);
  await saveToSecureStore('userFirstName', res.user.first_name);
  await saveToSecureStore('userLastName', res.user.last_name);
  await saveToSecureStore('userID', String(res.user.id));
  await setLoggedIn(true);
  try {
    await CacheVoiceContextAPI();
  } catch {
    // Non-fatal: voice capture can still ask the backend to infer context.
  }
  return res;
};

export const LogoutAPI = async (): Promise<void> => {
  // Soft logout: flip the UI auth flag but keep userToken in secure storage so
  // the Siri voice capture shortcut keeps working after app closure / restart.
  // The token is only cleared on a real auth failure (see ValidateStoredSession).
  await setLoggedIn(false);
};

export const GetMeAPI = () =>
  get<{ id: number; email: string; first_name: string; last_name: string }>(
    `/api/accounts/me/`
  );

export const ValidateStoredSessionAPI = async (): Promise<boolean> => {
  try {
    const user = await GetMeAPI();
    await saveToSecureStore('userEmail', user.email);
    await saveToSecureStore('userFirstName', user.first_name);
    await saveToSecureStore('userLastName', user.last_name);
    await saveToSecureStore('userID', String(user.id));
    return true;
  } catch (error) {
    if (isAuthError(error)) {
      await clearSecureStore();
      return false;
    }

    return true;
  }
};

export const RegisterPushTokenAPI = (expo_push_token: string) =>
  post(`/api/accounts/push-token/`, { expo_push_token });
