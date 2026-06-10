/**
 * Builders that adapt API records into the CaptureBar's mention/command options.
 * Shared by the Tasks (projects) and Finance (envelopes) capture bars.
 */

import { CommandOption, MentionOption } from '@/lib/captureTrigger';

import { Colors } from '@/constants/theme';
import type { Contact } from '@/api/people';
import type { Envelope } from '@/api/finance';
import type { ApiProject } from '@/api/tasks';

const FALLBACK_PERSON_COLOR = '#64748B';

function initialsFrom(name: string): string {
  return name
    .split(' ')
    .map((word) => word[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** People become @counterparty mentions. Drops contacts without a handle. */
export function buildMentionOptions(contacts: Contact[]): MentionOption[] {
  return contacts
    .map((contact) => {
      const handle = (contact.handle ?? '').replace(/^@/, '').trim();
      return {
        handle,
        name: contact.fullName,
        initials: initialsFrom(contact.fullName || '?'),
        org: contact.context?.name ?? '',
        contextSlug: contact.context?.slug ?? null,
        color: contact.context?.colorHex ?? FALLBACK_PERSON_COLOR,
      };
    })
    .filter((option) => option.handle.length > 0);
}

/** Projects become /project commands for the Tasks capture bar. */
export function buildProjectCommands(projects: ApiProject[]): CommandOption[] {
  return projects.map((project) => ({
    slug: project.slug || String(project.id),
    label: project.title,
    contextSlug: project.context?.slug ?? null,
    color: project.context?.color_hex ?? Colors.accent,
  }));
}

/** Envelopes become /envelope commands for the Finance capture bar. */
export function buildEnvelopeCommands(envelopes: Envelope[]): CommandOption[] {
  return envelopes.map((envelope) => ({
    slug: slugify(envelope.name),
    label: envelope.name,
    contextSlug: envelope.context_slug ?? null,
    color: Colors.accent,
  }));
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
