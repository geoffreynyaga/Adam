import { get } from './utils';

export function getPeopleList() {
  return get('/api/people/contacts/');
}

export function getFollowUps() {
  return get('/api/people/follow-ups/');
}
