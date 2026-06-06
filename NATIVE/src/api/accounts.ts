import { CacheVoiceContextAPI } from './contexts';
import { get, post, saveToSecureStore, clearSecureStore } from './utils';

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
  try {
    await CacheVoiceContextAPI();
  } catch {
    // Non-fatal: voice capture can still ask the backend to infer context.
  }
  return res;
};

export const LogoutAPI = async (): Promise<void> => {
  try {
    await post(`/api/accounts/logout/`, {});
  } finally {
    await clearSecureStore();
  }
};

export const GetMeAPI = () =>
  get<{ id: number; email: string; first_name: string; last_name: string }>(
    `/api/accounts/me/`
  );

export const RegisterPushTokenAPI = (expo_push_token: string) =>
  post(`/api/accounts/push-token/`, { expo_push_token });
