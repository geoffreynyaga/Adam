import { Contact } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { RelationshipStrengthBar } from './RelationshipStrengthBar';
import { formatDate } from '@/lib/utils';

interface ContactListRowProps {
  contact: Contact;
  isSelected: boolean;
  onClick: () => void;
}

export function ContactListRow({ contact, isSelected, onClick }: ContactListRowProps) {
  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors border-b border-stone-100 last:border-0 ${
        isSelected ? 'bg-stone-50' : 'hover:bg-stone-50'
      }`}
    >
      <Avatar initials={contact.initials} size="sm" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-stone-800 truncate">{contact.name}</p>
          {contact.hasOverdueFollowUp && (
            <span className="text-xs text-[#D97706] font-medium flex-shrink-0">Follow up</span>
          )}
        </div>
        <p className="text-xs text-stone-400 truncate">{contact.org}</p>
        <RelationshipStrengthBar score={contact.relationshipScore} strength={contact.relationshipStrength} />
      </div>
    </div>
  );
}
