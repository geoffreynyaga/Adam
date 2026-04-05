import type { Contact, JobContext, RelationshipStrength } from '@/types';
import { useMemo, useState } from 'react';

import { AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { NewPersonPanel } from '@/components/people/NewPersonPanel';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { RelationshipGraph } from '@/components/people/RelationshipGraph';
import { ViewToggle } from './ViewToggle';
import { formatDate } from '@/lib/utils';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';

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
  context: ApiContext | null;
  relationship_strength: number;
  last_contacted_at: string | null;
  is_active: boolean;
  created_at: string;
}


// ─── Adapter: API → Contact type ─────────────────────────────────────────────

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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function initials(fullName: string) {
  return fullName.trim().split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

type PeopleView = 'list' | 'map';

function strengthColor(score: number) {
  if (score >= 70) return '#16A34A';
  if (score >= 40) return '#D97706';
  return '#DC2626';
}

// ─── Score ring ───────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 44 }: { score: number; size?: number }) {
  const r = (size / 2) - 3;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const color = strengthColor(score);
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0">
      <circle cx={c} cy={c} r={r} fill="none" stroke="#E5E7EB" strokeWidth="2.5" />
      <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth="2.5"
        strokeLinecap="round" strokeDasharray={`${dash} ${circ}`}
        transform={`rotate(-90 ${c} ${c})`} />
    </svg>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

function PersonCard({ contact, isSelected, onClick }: { contact: ApiContact; isSelected: boolean; onClick: () => void }) {
  const size = 44;
  const orgColour = contact.context?.color_hex ?? '#6B7280';
  return (
    <button
      onClick={onClick}
      className={`relative w-full text-left bg-white rounded-xl p-4 border transition-all hover:shadow-sm ${
        isSelected ? 'border-stone-400 shadow-sm' : 'border-stone-200'
      }`}
    >
      {/* org colour dot — top-right */}
      <span
        className="absolute top-3 right-3 w-2 h-2 rounded-full"
        style={{ backgroundColor: orgColour }}
        title={contact.context?.name}
      />

      <div className="flex items-center gap-3">
        <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
          <ScoreRing score={contact.relationship_strength} size={size} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex items-center justify-center text-xs font-semibold rounded-full w-7 h-7 bg-stone-200 text-stone-600">
              {initials(contact.full_name)}
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight truncate text-stone-900"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}>
            {contact.full_name}
          </p>
          {contact.context && (
            <p className="text-xs truncate text-stone-400">{contact.context.name}</p>
          )}
          <p className="text-[11px] text-stone-300 mt-0.5">
            {contact.last_contacted_at ? formatDate(contact.last_contacted_at) : 'Never contacted'}
          </p>
        </div>
      </div>
    </button>
  );
}

// ─── Detail panel ─────────────────────────────────────────────────────────────

function PersonDetail({ contact, onClose }: { contact: ApiContact; onClose: () => void }) {
  const orgColour = contact.context?.color_hex ?? '#6B7280';
  return (
    <div className="flex flex-col flex-shrink-0 h-full overflow-y-auto bg-white border-l w-72 border-stone-200">
      <div
        className="flex items-start justify-between p-5 border-b border-stone-100"
        style={{ borderTop: `3px solid ${orgColour}` }}
      >
        <div>
          <p className="font-semibold text-stone-900">{contact.full_name}</p>
          {contact.context && (
            <p className="text-xs mt-0.5" style={{ color: orgColour }}>{contact.context.name}</p>
          )}
          {contact.handle && (
            <p className="text-xs text-stone-400">@{contact.handle}</p>
          )}
        </div>
        <button onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="px-5 py-4 space-y-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide font-medium text-stone-400 mb-1">Relationship strength</p>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-stone-100">
              <div className="h-1.5 rounded-full transition-all"
                style={{ width: `${contact.relationship_strength}%`, backgroundColor: strengthColor(contact.relationship_strength) }} />
            </div>
            <span className="text-xs text-stone-500">{contact.relationship_strength}</span>
          </div>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-wide font-medium text-stone-400 mb-1">Last contact</p>
          <p className="text-sm text-stone-700">
            {contact.last_contacted_at ? formatDate(contact.last_contacted_at) : 'Never'}
          </p>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-wide font-medium text-stone-400 mb-1">Added</p>
          <p className="text-sm text-stone-700">{formatDate(contact.created_at)}</p>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function People() {
  const [selected, setSelected] = useState<ApiContact | null>(null);
  const [contextFilter, setContextFilter] = useState<number | null>(null);
  const [view, setView] = useState<PeopleView>('list');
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

  // Adapted contacts for the graph
  const graphContacts = useMemo(() => apiContacts.map(adaptContact), [apiContacts]);
  const selectedGraphContact = useMemo(
    () => selected ? adaptContact(selected) : null,
    [selected],
  );

  function handleSelect(contact: ApiContact) {
    setSelected(prev => prev?.id === contact.id ? null : contact);
  }

  function handleGraphSelect(contact: Contact) {
    const api = apiContacts.find(c => c.id === contact.id) ?? null;
    setSelected(prev => prev?.id === api?.id ? null : api);
  }

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex flex-col flex-1 overflow-hidden">
        <PageWrapper
          title="People"
          subtitle={isLoading ? 'Loading…' : `${filtered.length} contacts`}
          action={
            <div className="flex items-center gap-2">
              <ViewToggle active={view} onChange={setView} />
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                + New person
              </Button>
            </div>
          }
        >
          {/* Context filters — list view only */}
          {view === 'list' && !isLoading && !isError && contexts.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              <button
                onClick={() => setContextFilter(null)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  contextFilter === null
                    ? 'bg-stone-800 text-white'
                    : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                }`}
              >
                All
              </button>
              {contexts.map(ctx => (
                <button
                  key={ctx.id}
                  onClick={() => setContextFilter(prev => prev === ctx.id ? null : ctx.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    contextFilter === ctx.id
                      ? 'text-white border-transparent'
                      : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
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
              Loading contacts…
            </div>
          )}
          {isError && (
            <div className="flex items-center justify-center py-20 text-sm text-red-400">
              Could not load contacts.
            </div>
          )}

          {!isLoading && !isError && view === 'list' && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {filtered.map(contact => (
                <PersonCard
                  key={contact.id}
                  contact={contact}
                  isSelected={selected?.id === contact.id}
                  onClick={() => handleSelect(contact)}
                />
              ))}
            </div>
          )}

          {!isLoading && !isError && view === 'map' && (
            <div style={{ height: '70vh' }}>
              <RelationshipGraph
                contacts={graphContacts}
                selectedId={selectedGraphContact?.id ?? null}
                onSelect={handleGraphSelect}
              />
            </div>
          )}
        </PageWrapper>
      </div>

      <AnimatePresence>
        {selected && (
          <PersonDetail
            key={selected.id}
            contact={selected}
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>

      <NewPersonPanel open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
