import type { Contact, JobContext, RelationshipStrength } from '@/types';
import { getPeopleList, updatePerson } from '@/api/people.api';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/Button';
import { NewPersonPanel } from '@/components/people/NewPersonPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { RelationshipGraph } from '@/components/people/RelationshipGraph';
import { ResponsiveOverlayPanel } from '@/components/ui/ResponsiveOverlayPanel';
import { ViewToggle } from './ViewToggle';
import { formatDate } from '@/lib/datetime';
import { getJobContexts } from '@/api/contexts.api';

// ─── API shape ────────────────────────────────────────────────────────────────

interface ApiContext {
  id: number;
  name: string;
  slug: string;
  color_hex: string;
}

interface ApiContact {
  id: string;
  full_name: string;
  handle: string | null;
  description: string;
  aliases: string;
  context: ApiContext | null;
  relationship_strength: number;
  last_contacted_at: string | null;
  is_active: boolean;
  created_at: string;
}

// ─── Adapter: API → Contact type (graph only) ─────────────────────────────────

function adaptContact(c: ApiContact): Contact {
  const score = c.relationship_strength;
  const strength: RelationshipStrength = score >= 70 ? 'green' : score >= 40 ? 'amber' : 'red';
  const inits = c.full_name.trim().split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return {
    id:                   c.id,
    name:                 c.full_name,
    initials:             inits,
    org:                  c.context?.name ?? '',
    orgColour:            c.context?.color_hex,
    jobContext:           (c.context?.slug as JobContext) ?? '',
    relationshipScore:    score,
    relationshipStrength: strength,
    lastContactDate:      c.last_contacted_at ?? '',
    hasOverdueFollowUp:   false,
    preferredChannels:    [],
    interactionTimeline:  [],
    effortLog:            [],
    mapX:                 50,
    mapY:                 50,
  };
}

type PeopleView = 'list' | 'graph';

function strengthColor(score: number) {
  if (score >= 70) return '#16A34A';
  if (score >= 40) return '#D97706';
  return '#DC2626';
}

function strengthLabel(score: number) {
  if (score >= 70) return 'warm';
  if (score >= 40) return 'steady';
  return 'fading';
}

function contextTint(color: string) {
  return {
    backgroundColor: `${color}1A`,
    color,
  };
}

// ─── Row ─────────────────────────────────────────────────────────────────────

function PersonRow({ contact, onClick }: { contact: ApiContact; onClick: () => void }) {
  const orgColour = contact.context?.color_hex ?? '#9CA3AF';
  const initials = contact.full_name.trim().split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();
  return (
    <button
      onClick={onClick}
      className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-ink/5 px-4 py-3.5 text-left transition-colors last:border-b-0 hover:bg-surface sm:grid-cols-[minmax(0,1fr)_140px_120px] sm:items-center sm:px-[18px]"
    >
      {/* name + handle */}
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border-2 border-white text-[11px] font-semibold text-white shadow-sm"
          style={{ backgroundColor: orgColour, fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          {initials || '?'}
        </span>
        <span
          className="h-2 w-2 flex-shrink-0 rounded-full"
          style={{ backgroundColor: strengthColor(contact.relationship_strength) }}
          title={`Strength ${contact.relationship_strength}`}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            {contact.full_name}
          </p>
          <p className="truncate text-[11px] text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
            {contact.handle ? `@${contact.handle}` : strengthLabel(contact.relationship_strength)}
          </p>
        </div>
      </div>

      {/* context badge — hidden on very small screens */}
      {contact.context && (
        <span
          className="hidden w-fit flex-shrink-0 items-center rounded-full px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.08em] sm:inline-flex"
          style={{ ...contextTint(orgColour), fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
        >
          {contact.context.name}
        </span>
      )}

      {/* last contact */}
      <p className="text-right text-xs text-mute sm:w-24" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
        {contact.last_contacted_at ? formatDate(contact.last_contacted_at) : 'Never'}
      </p>
    </button>
  );
}

// ─── Edit panel ───────────────────────────────────────────────────────────────

interface EditPanelProps {
  contact: ApiContact;
  open: boolean;
  onClose: () => void;
}

function EditPanel({ contact, open, onClose }: EditPanelProps) {
  const qc = useQueryClient();
  const [fullName, setFullName] = useState(contact.full_name);
  const [description, setDescription] = useState(contact.description ?? '');
  const [aliases, setAliases] = useState(contact.aliases ?? '');
  const [handle, setHandle] = useState(contact.handle ?? '');
  const [contextSlug, setContextSlug] = useState(contact.context?.slug ?? '');
  const [error, setError] = useState('');

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
    enabled: open,
    staleTime: 300_000,
  });

  const mutation = useMutation({
    mutationFn: (data: Parameters<typeof updatePerson>[1]) => updatePerson(contact.id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['people'] });
      onClose();
    },
    onError: () => setError('Could not save changes. Try again.'),
  });

  function handleSave() {
    if (!fullName.trim()) { setError('Name is required.'); return; }
    setError('');
    mutation.mutate({
      full_name: fullName.trim(),
      description: description.trim() || undefined,
      aliases: aliases.trim() || undefined,
      handle: handle.trim() || undefined,
      context_slug: contextSlug || null,
    });
  }

  const orgColour = contact.context?.color_hex ?? '#9CA3AF';

  const footer = (
    <div className="flex items-center gap-3 w-full">
      <button
        type="button"
        onClick={onClose}
        disabled={mutation.isPending}
        className="flex-1 rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50 disabled:opacity-50"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={mutation.isPending}
        className="flex-1 rounded-lg bg-[#D83A2E] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
        style={{ fontFamily: 'Inter, ui-sans-serif' }}
      >
        {mutation.isPending ? 'Saving...' : 'Save'}
      </button>
    </div>
  );

  return (
    <ResponsiveOverlayPanel
      open={open}
      onClose={onClose}
      title={contact.full_name}
      description={contact.context?.name}
      footer={footer}
    >
      <div className="space-y-5">
        {/* strength bar */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            Relationship strength
          </p>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-stone-100">
              <div
                className="h-1.5 rounded-full transition-all"
                style={{ width: `${contact.relationship_strength}%`, backgroundColor: strengthColor(contact.relationship_strength) }}
              />
            </div>
            <span className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>{contact.relationship_strength}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-0.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Last contact</p>
            <p>{contact.last_contacted_at ? formatDate(contact.last_contacted_at) : 'Never'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-0.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Added</p>
            <p>{formatDate(contact.created_at)}</p>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-5 space-y-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            Edit
          </p>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Full name</p>
            <input
              type="text"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            />
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              Description
            </p>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              placeholder="Who is this person? e.g. cousin, lends money regularly, works at KCB"
              className="w-full resize-none rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            />
            <p className="mt-1 text-[10px] text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              Passed to the AI when this person is @mentioned in a capture.
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              Aliases
            </p>
            <input
              type="text"
              value={aliases}
              onChange={e => setAliases(e.target.value)}
              placeholder="gnyaga geoffreynyaga mama"
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            />
            <p className="mt-1 text-[10px] text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              Other names, nicknames, or platform handles. Space or comma separated.
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Handle</p>
            <div className="flex items-center gap-1">
              <span className="text-sm text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>@</span>
              <input
                type="text"
                value={handle}
                onChange={e => setHandle(e.target.value)}
                placeholder="e.g. john"
                className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              />
            </div>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>Context</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setContextSlug('')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  contextSlug === '' ? 'bg-ink text-white border-ink' : 'bg-surface text-stone-500 border-stone-200 hover:border-ink/30'
                }`}
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              >
                None
              </button>
              {(jobContexts as { id: number; name: string; slug: string; color_hex?: string }[]).map(ctx => (
                <button
                  key={ctx.slug}
                  type="button"
                  onClick={() => setContextSlug(ctx.slug)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    contextSlug === ctx.slug ? 'bg-ink text-white border-ink' : 'bg-surface text-stone-500 border-stone-200 hover:border-ink/30'
                  }`}
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  {ctx.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-600" style={{ fontFamily: 'Inter, ui-sans-serif' }}>{error}</p>
        )}
      </div>
    </ResponsiveOverlayPanel>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function People() {
  const [selected, setSelected] = useState<ApiContact | null>(null);
  const [contextFilter, setContextFilter] = useState<number | null>(null);
  const [view, setView] = useState<PeopleView>('graph');
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState('');

  const { data: apiContacts = [] as ApiContact[], isLoading, isError } = useQuery<ApiContact[]>({
    queryKey: ['people'],
    queryFn: getPeopleList,
  });

  const contexts = useMemo(() => {
    const seen = new Map<number, ApiContext>();
    apiContacts.forEach(c => {
      if (c.context && !seen.has(c.context.id)) {
        seen.set(c.context.id, c.context);
      }
    });
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [apiContacts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apiContacts.filter(c => {
      if (contextFilter !== null && c.context?.id !== contextFilter) return false;
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q)
        || (c.handle ?? '').toLowerCase().includes(q)
        || (c.aliases ?? '').toLowerCase().includes(q)
        || (c.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [apiContacts, contextFilter, query]);

  const graphContacts = useMemo(() => apiContacts.map(adaptContact), [apiContacts]);
  const selectedGraphContact = useMemo(
    () => selected ? adaptContact(selected) : null,
    [selected],
  );

  function handleGraphSelect(contact: Contact) {
    const api = apiContacts.find(c => c.id === contact.id) ?? null;
    setSelected(prev => prev?.id === api?.id ? null : api);
  }

  const dormantCount = apiContacts.filter(contact => !contact.last_contacted_at).length;
  const warmCount = apiContacts.filter(contact => contact.relationship_strength >= 70).length;
  const averageStrength = apiContacts.length
    ? Math.round(apiContacts.reduce((sum, contact) => sum + contact.relationship_strength, 0) / apiContacts.length)
    : 0;

  return (
    <PageWrapper
      title="People"
      subtitle={isLoading ? 'Loading...' : `${filtered.length} contacts`}
      hideSubtitleOnMobile
      mainClassName={view === 'graph' ? 'overflow-hidden flex flex-col gap-4' : 'flex flex-col gap-4'}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ViewToggle active={view} onChange={setView} />
          <Button size="sm" onClick={() => setCreateOpen(true)} className="whitespace-nowrap">
            + New person
          </Button>
        </div>
      }
    >
      {!isLoading && !isError && (
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="card-frost px-4 py-3">
            <p className="eyebrow">Network</p>
            <p className="mt-2 text-2xl text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {apiContacts.length}
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>people Adam can remember for you</p>
          </div>
          <div className="card-frost px-4 py-3">
            <p className="eyebrow">Warm ties</p>
            <p className="mt-2 text-2xl text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {warmCount}
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>relationships above 70 strength</p>
          </div>
          <div className="card-frost bg-gradient-to-br from-peach/60 to-white/55 px-4 py-3">
            <p className="eyebrow">Needs a ping</p>
            <p className="mt-2 text-2xl text-ink" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
              {dormantCount}
            </p>
            <p className="mt-1 text-xs text-mute" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>never contacted yet · avg strength {averageStrength}</p>
          </div>
        </section>
      )}

      {/* Context filters */}
      {!isLoading && !isError && contexts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setContextFilter(null)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              contextFilter === null ? 'bg-ink text-cream' : 'bg-ink/5 text-ink-2 hover:bg-ink/10'
            }`}
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            All
          </button>
          {contexts.map(ctx => (
            <button
              key={ctx.id}
              onClick={() => setContextFilter(prev => prev === ctx.id ? null : ctx.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                contextFilter === ctx.id ? 'text-white border-transparent' : 'bg-surface-2 text-ink-2 border-ink/15 hover:border-ink/30'
              }`}
              style={contextFilter === ctx.id ? { backgroundColor: ctx.color_hex, borderColor: ctx.color_hex } : {}}
            >
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: contextFilter === ctx.id ? 'rgba(255,255,255,0.7)' : ctx.color_hex }}
              />
              {ctx.name}
            </button>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-20 text-sm text-mute">
          Loading contacts...
        </div>
      )}
      {isError && (
        <div className="flex items-center justify-center py-20 text-sm text-red-400">
          Could not load contacts.
        </div>
      )}

      {!isLoading && !isError && view === 'list' && (
        <div className="card-frost flex max-h-[70vh] flex-col overflow-hidden">
          <div className="border-b border-ink/10 bg-surface px-3 py-2.5 sm:px-[14px]">
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name, handle, alias, or description"
              className="w-full rounded-md border border-ink/10 bg-surface-2 px-3 py-1.5 text-sm text-ink placeholder:text-mute focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
            />
          </div>

          {/* Table header — desktop only */}
          <div className="hidden grid-cols-[minmax(0,1fr)_140px_120px] gap-3 border-b border-ink/10 bg-surface px-[18px] py-3 sm:grid">
            <p className="eyebrow">Name</p>
            <p className="eyebrow">Context</p>
            <p className="eyebrow text-right">Last contact</p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {filtered.length === 0 && (
              <p className="px-4 py-8 text-sm text-center text-mute italic" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                {query.trim() ? 'No matches.' : 'No contacts yet.'}
              </p>
            )}

            {filtered.map(contact => (
              <PersonRow
                key={contact.id}
                contact={contact}
                onClick={() => setSelected(contact)}
              />
            ))}
          </div>
        </div>
      )}

      {!isLoading && !isError && view === 'graph' && (
        <div className="min-h-[520px] flex-1">
          <RelationshipGraph
            contacts={
              contextFilter !== null
                ? filtered.map(adaptContact)
                : graphContacts
            }
            selectedId={selectedGraphContact?.id ?? null}
            onSelect={handleGraphSelect}
          />
        </div>
      )}

      {selected && (
        <EditPanel
          key={selected.id}
          contact={selected}
          open={selected !== null}
          onClose={() => setSelected(null)}
        />
      )}

      <NewPersonPanel open={createOpen} onClose={() => setCreateOpen(false)} />
    </PageWrapper>
  );
}
