import { get } from './utils';

export function getPeopleList() {
  return get('/api/people/contacts/');
}
