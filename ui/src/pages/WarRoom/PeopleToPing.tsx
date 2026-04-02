import { Contact, ContactChannel } from '@/types';
import { DUMMY_PEOPLE_TO_PING } from '@/data/dummy';
import { SectionHeader } from '@/components/ui/SectionHeader';

const channelConfig: Record<ContactChannel, { label: string; color: string }> = {
  email:       { label: 'Email',  color: 'bg-blue-50 text-blue-700 border-blue-200' },
  mattermost:  { label: 'MM',     color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  whatsapp:    { label: 'WA',     color: 'bg-green-50 text-green-700 border-green-200' },
  meet:        { label: 'Meet',   color: 'bg-amber-50 text-amber-700 border-amber-200' },
  call:        { label: 'Call',   color: 'bg-stone-50 text-stone-600 border-stone-200' },
  sms:         { label: 'SMS',    color: 'bg-purple-50 text-purple-700 border-purple-200' },
};

function ChannelCapsule({ channel }: { channel: ContactChannel }) {
  const { label, color } = channelConfig[channel];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${color}`}>
      {label}
    </span>
  );
}

function daysAgo(dateStr: string): string {
  const now = new Date();
  const past = new Date(dateStr);
  const days = Math.round((now.getTime() - past.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

export function PeopleToPing() {
  if (!DUMMY_PEOPLE_TO_PING.length) return null;

  return (
    <div>
      <SectionHeader title="People to ping" />
      <div className="grid grid-cols-2 gap-2">
        {DUMMY_PEOPLE_TO_PING.map(contact => (
          <PingCard key={contact.id} contact={contact} />
        ))}
      </div>
    </div>
  );
}

function PingCard({ contact }: { contact: Contact }) {
  return (
    <div className="bg-white border border-stone-200 rounded-lg px-4 py-3">
      {/* Name + org */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p
            className="text-sm font-semibold text-stone-900 leading-tight"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            {contact.name}
          </p>
          <p className="text-xs text-stone-400 mt-0.5">{contact.org}</p>
        </div>
        <span className="text-[10px] text-[#D97706] font-semibold flex-shrink-0 mt-0.5">
          {daysAgo(contact.lastContactDate)}
        </span>
      </div>

      {/* Channel capsules */}
      <div className="flex gap-1.5 mt-2.5 flex-wrap">
        {contact.preferredChannels.map(ch => (
          <ChannelCapsule key={ch} channel={ch} />
        ))}
      </div>
    </div>
  );
}
