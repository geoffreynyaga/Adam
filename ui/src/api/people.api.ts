import { get, post } from './utils';

export function getPeopleList() {
  return get('/api/people/contacts/');
}

export interface CreatePersonPayload {
  full_name: string;
  handle?: string;
  context_slug?: string | null;
}

export function createPerson(payload: CreatePersonPayload) {
  return post('/api/people/contacts/', payload);
}

export function getFollowUps() {
  return get('/api/people/follow-ups/');
}
