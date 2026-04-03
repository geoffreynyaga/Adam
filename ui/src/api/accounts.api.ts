import { get } from './utils';

export function getMe() {
  return get('/api/accounts/me/');
}
