import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Contact, ContactChannel, RelationshipStrength } from '@/types';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { RelationshipGraph } from '@/components/people/RelationshipGraph';
import { PersonDetailPanel } from '@/components/people/PersonDetailPanel';
import { ViewToggle } from './ViewToggle';
import { DUMMY_CONTACTS } from '@/data/dummy';
import { formatDate } from '@/lib/utils';

type PeopleView = 'list' | 'map';

// ─── Relationship score ring ──────────────────────────────────────────────────
// SVG arc proportional to score, colored by strength. Inspired by Clay/Monica.

const ringColors: Record<RelationshipStrength, string> = {
  green: '#16A34A',
  amber: '#D97706',
  red: '#DC2626',
};

function ScoreRing({ score, strength, size = 44 }: { score: number; strength: RelationshipStrength; size?: number }) {
  const r = (size / 2) - 3;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const color = ringColors[strength];
  const cx = size / 2;
  const cy = size / 2;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#E5E7EB" strokeWidth="2.5" />
      <circle
        cx={cx} cy={cy} r={r}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        transform={`rotate(-90 ${cx} ${cy})`}
      />
    </svg>
  );
}

// ─── Channel shorthand ───────────────────────────────────────────────────────

const channelLabels: Record<ContactChannel, string> = {
  email: 'Email',
  mattermost: 'MM',
  whatsapp: 'WA',
  meet: 'Meet',
  call: 'Call',
  sms: 'SMS',
};

// ─── Person card ─────────────────────────────────────────────────────────────

function PersonCard({ contact, isSelected, onClick }: { contact: Contact; isSelected: boolean; onClick: () => void }) {
  const avatarSize = 44;

  return (
    <button
      onClick={onClick}
      className={`w-full text-left bg-white rounded-xl p-4 border transition-all hover:shadow-sm ${
        isSelected ? 'border-stone-400 shadow-sm' : 'border-stone-200'
      }`}
    >
      {/* Avatar + ring + name row */}
      <div className="flex items-center gap-3">
        <div className="relative flex-shrink-0" style={{ width: avatarSize, height: avatarSize }}>
          <ScoreRing score={contact.relationshipScore} strength={contact.relationshipStrength} size={avatarSize} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-7 h-7 rounded-full bg-stone-200 text-stone-600 text-xs font-semibold flex items-center justify-center">
              {contact.initials}
            </div>
          </div>
          {contact.hasOverdueFollowUp && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-[#D97706] rounded-full border-2 border-white" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-1">
            <p
              className="text-sm font-semibold text-stone-900 leading-tight truncate"
              style={{ fontFamily: 'Syne, ui-sans-serif' }}
            >
              {contact.name}
            </p>
            {contact.hasOverdueFollowUp && (
              <span
                className="text-[9px] font-black text-[#D97706] flex-shrink-0 mt-0.5 uppercase tracking-widest"
                style={{ fontFamily: 'Syne, ui-sans-serif' }}
              >
                ping
              </span>
            )}
          </div>
          <p className="text-xs text-stone-400 truncate">{contact.org}</p>
          <p className="text-[11px] text-stone-300 mt-0.5">
            {formatDate(contact.lastContactDate)}
          </p>
        </div>
      </div>

      {/* Channels */}
      <div className="flex gap-1 mt-3 flex-wrap">
        {contact.preferredChannels.map(ch => (
          <span
            key={ch}
            className="text-[10px] text-stone-400 border border-stone-200 px-1.5 py-0.5 rounded leading-none"
          >
            {channelLabels[ch]}
          </span>
        ))}
      </div>
    </button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function People() {
  const [view, setView] = useState<PeopleView>('list');
  const [selected, setSelected] = useState<Contact | null>(null);

  function handleSelect(contact: Contact) {
    setSelected(prev => prev?.id === contact.id ? null : contact);
  }

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 flex flex-col overflow-hidden">
        <PageWrapper
          title="People"
          subtitle={`${DUMMY_CONTACTS.length} contacts`}
          action={<ViewToggle active={view} onChange={setView} />}
          className="overflow-hidden"
        >
          {view === 'list' && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {DUMMY_CONTACTS.map(contact => (
                <PersonCard
                  key={contact.id}
                  contact={contact}
                  isSelected={selected?.id === contact.id}
                  onClick={() => handleSelect(contact)}
                />
              ))}
            </div>
          )}
          {view === 'map' && (
            <div className="h-[calc(100vh-180px)]">
              <RelationshipGraph
                contacts={DUMMY_CONTACTS}
                selectedId={selected?.id ?? null}
                onSelect={handleSelect}
              />
            </div>
          )}
        </PageWrapper>
      </div>

      <AnimatePresence>
        {selected && (
          <PersonDetailPanel
            key={selected.id}
            contact={selected}
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
