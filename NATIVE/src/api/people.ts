import { get } from './utils';

export interface Contact {
  id: number;
  fullName: string;
  handle: string | null;
  context: {
    id: number;
    name: string;
    slug: string;
    colorHex: string;
  } | null;
}

export const GetContactsAPI = async (): Promise<Contact[]> => {
  const data = await get<{
    id: number;
    full_name: string;
    handle: string | null;
    context: { id: number; name: string; slug: string; color_hex: string } | null;
  }[]>('/api/people/contacts/');

  return data.map((contact) => ({
    id: contact.id,
    fullName: contact.full_name,
    handle: contact.handle,
    context: contact.context
      ? {
          id: contact.context.id,
          name: contact.context.name,
          slug: contact.context.slug,
          colorHex: contact.context.color_hex,
        }
      : null,
  }));
};
