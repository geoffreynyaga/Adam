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

// ─── Row ─────────────────────────────────────────────────────────────────────

function PersonRow({ contact, onClick }: { contact: ApiContact; onClick: () => void }) {
  const orgColour = contact.context?.color_hex ?? '#9CA3AF';
  return (
    <button
      onClick={onClick}
      className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-stone-50 transition-colors border-b border-stone-100 last:border-b-0"
    >
      {/* strength dot */}
      <span
        className="flex-shrink-0 w-2 h-2 rounded-full"
        style={{ backgroundColor: strengthColor(contact.relationship_strength) }}
        title={`Strength ${contact.relationship_strength}`}
      />

      {/* name + handle */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-stone-900 truncate" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          {contact.full_name}
        </p>
        {contact.handle && (
          <p className="text-xs text-stone-400 truncate">@{contact.handle}</p>
        )}
      </div>

      {/* context badge — hidden on very small screens */}
      {contact.context && (
        <span
          className="hidden sm:inline-flex flex-shrink-0 items-center px-2 py-0.5 rounded text-[10px] font-medium"
          style={{ backgroundColor: `${orgColour}18`, color: orgColour }}
        >
          {contact.context.name}
        </span>
      )}

      {/* last contact */}
      <p className="flex-shrink-0 text-xs text-stone-400 w-24 text-right">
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
        className="flex-1 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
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
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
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
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-0.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Last contact</p>
            <p>{contact.last_contacted_at ? formatDate(contact.last_contacted_at) : 'Never'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-0.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Added</p>
            <p>{formatDate(contact.created_at)}</p>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-5 space-y-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
            Edit
          </p>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Full name</p>
            <input
              type="text"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            />
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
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
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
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
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Handle</p>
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
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Context</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setContextSlug('')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  contextSlug === '' ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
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
                    contextSlug === ctx.slug ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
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

  const filtered = contextFilter !== null
    ? apiContacts.filter(c => c.context?.id === contextFilter)
    : apiContacts;

  const graphContacts = useMemo(() => apiContacts.map(adaptContact), [apiContacts]);
  const selectedGraphContact = useMemo(
    () => selected ? adaptContact(selected) : null,
    [selected],
  );

  function handleGraphSelect(contact: Contact) {
    const api = apiContacts.find(c => c.id === contact.id) ?? null;
    setSelected(prev => prev?.id === api?.id ? null : api);
  }

  return (
    <PageWrapper
      title="People"
      subtitle={isLoading ? 'Loading...' : `${filtered.length} contacts`}
      mainClassName={view === 'graph' ? 'p-0 overflow-hidden flex flex-col' : ''}
      action={
        <div className="flex items-center gap-2">
          <ViewToggle active={view} onChange={setView} />
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            + New person
          </Button>
        </div>
      }
    >
      {/* Context filters */}
      {view === 'list' && !isLoading && !isError && contexts.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            onClick={() => setContextFilter(null)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              contextFilter === null ? 'bg-stone-800 text-white' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
            }`}
          >
            All
          </button>
          {contexts.map(ctx => (
            <button
              key={ctx.id}
              onClick={() => setContextFilter(prev => prev === ctx.id ? null : ctx.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                contextFilter === ctx.id ? 'text-white border-transparent' : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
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
        <div className="flex items-center justify-center py-20 text-sm text-stone-400">
          Loading contacts...
        </div>
      )}
      {isError && (
        <div className="flex items-center justify-center py-20 text-sm text-red-400">
          Could not load contacts.
        </div>
      )}

      {!isLoading && !isError && view === 'list' && (
        <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
          {/* Table header — desktop only */}
          <div className="hidden sm:flex items-center gap-3 px-4 py-2 border-b border-stone-100 bg-stone-50">
            <span className="w-2 flex-shrink-0" />
            <p className="flex-1 text-[10px] font-bold uppercase tracking-widest text-stone-400" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Name</p>
            <p className="hidden sm:block text-[10px] font-bold uppercase tracking-widest text-stone-400 w-24" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Context</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 w-24 text-right" style={{ fontFamily: 'Syne, ui-sans-serif' }}>Last contact</p>
          </div>

          {filtered.length === 0 && (
            <p className="px-4 py-8 text-sm text-center text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              No contacts yet.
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
      )}

      {!isLoading && !isError && view === 'graph' && (
        <div className="h-full min-h-0">
          <RelationshipGraph
            contacts={graphContacts}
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
