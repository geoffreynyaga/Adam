import { AnimatePresence } from 'framer-motion';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { formatDate } from '@/lib/utils';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Organisation {
  id: string;
  name: string;
  colour: string;
  job_context: string;
}

interface Contact {
  id: string;
  full_name: string;
  handle: string | null;
  organisation: Organisation | null;
  relationship_strength: number;
  last_contacted_at: string | null;
  is_active: boolean;
  created_at: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function initials(fullName: string) {
  return fullName.trim().split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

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

function PersonCard({ contact, isSelected, onClick }: { contact: Contact; isSelected: boolean; onClick: () => void }) {
  const size = 44;
  const orgColour = contact.organisation?.colour ?? '#6B7280';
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
        title={contact.organisation?.name}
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
          {contact.organisation && (
            <p className="text-xs truncate text-stone-400">{contact.organisation.name}</p>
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

function PersonDetail({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const orgColour = contact.organisation?.colour ?? '#6B7280';
  return (
    <div className="flex flex-col flex-shrink-0 h-full overflow-y-auto bg-white border-l w-72 border-stone-200">
      <div
        className="flex items-start justify-between p-5 border-b border-stone-100"
        style={{ borderTop: `3px solid ${orgColour}` }}
      >
        <div>
          <p className="font-semibold text-stone-900">{contact.full_name}</p>
          {contact.organisation && (
            <p className="text-xs mt-0.5" style={{ color: orgColour }}>{contact.organisation.name}</p>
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
  const [selected, setSelected] = useState<Contact | null>(null);
  const [orgFilter, setOrgFilter] = useState<string | null>(null);

  const { data: contacts = [] as Contact[], isLoading, isError } = useQuery<Contact[]>({
    queryKey: ['people'],
    queryFn: getPeopleList,
  });

  const orgs = useMemo(() => {
    const seen = new Map<string, Organisation>();
    contacts.forEach(c => {
      if (c.organisation && !seen.has(c.organisation.id)) {
        seen.set(c.organisation.id, c.organisation);
      }
    });
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts]);

  const filtered = orgFilter
    ? contacts.filter(c => c.organisation?.id === orgFilter)
    : contacts;

  function handleSelect(contact: Contact) {
    setSelected(prev => prev?.id === contact.id ? null : contact);
  }

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex flex-col flex-1 overflow-hidden">
        <PageWrapper
          title="People"
          subtitle={isLoading ? 'Loading…' : `${filtered.length} contacts`}
        >
          {/* Org filters */}
          {!isLoading && !isError && orgs.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              <button
                onClick={() => setOrgFilter(null)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  orgFilter === null
                    ? 'bg-stone-800 text-white'
                    : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                }`}
              >
                All
              </button>
              {orgs.map(org => (
                <button
                  key={org.id}
                  onClick={() => setOrgFilter(prev => prev === org.id ? null : org.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    orgFilter === org.id
                      ? 'text-white border-transparent'
                      : 'bg-white text-stone-500 border-stone-200 hover:border-stone-300'
                  }`}
                  style={orgFilter === org.id ? { backgroundColor: org.colour, borderColor: org.colour } : {}}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: orgFilter === org.id ? 'rgba(255,255,255,0.7)' : org.colour }}
                  />
                  {org.name}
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
          {!isLoading && !isError && (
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
    </div>
  );
}
