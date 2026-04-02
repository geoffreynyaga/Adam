import { Contact } from '@/types';
import { Avatar } from '@/components/ui/Avatar';

interface ContactNodeProps {
  contact: Contact;
  isSelected: boolean;
  onClick: () => void;
}

const strengthRing: Record<string, string> = {
  green: 'ring-2 ring-green-400',
  amber: 'ring-2 ring-amber-400',
  red: 'ring-2 ring-red-400',
};

export function ContactNode({ contact, isSelected, onClick }: ContactNodeProps) {
  return (
    <button
      onClick={onClick}
      className={`absolute flex flex-col items-center gap-1 group -translate-x-1/2 -translate-y-1/2 ${isSelected ? 'z-10' : ''}`}
      style={{ left: `${contact.mapX}%`, top: `${contact.mapY}%` }}
    >
      <div className={`rounded-full transition-all ${strengthRing[contact.relationshipStrength]} ${isSelected ? 'scale-110' : 'group-hover:scale-105'}`}>
        <Avatar initials={contact.initials} size="md" />
      </div>
      <span className="text-xs text-stone-600 font-medium whitespace-nowrap bg-white/80 px-1 rounded">
        {contact.name.split(' ')[0]}
      </span>
      {contact.hasOverdueFollowUp && (
        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#D97706] rounded-full border border-white" />
      )}
    </button>
  );
}
