/**
 * UI auth state, kept separate from the API credential.
 *
 * `userToken` must persist across logout and phone restarts so the Siri voice
 * capture shortcut can still reach the API when the app is closed. Because of
 * that, the presence of a token no longer means "the user is signed in" — this
 * flag is the real gate for showing the app vs the login screen.
 */

import { getFromSecureStore, saveToSecureStore } from '@/api/utils';

export async function getLoggedIn(): Promise<boolean> {
  return (await getFromSecureStore('isLoggedIn')) === '1';
}

export async function setLoggedIn(value: boolean): Promise<void> {
  await saveToSecureStore('isLoggedIn', value ? '1' : '0');
}
