import { Contact } from '@/types';
import { ContactNode } from './ContactNode';

interface MindMapProps {
  contacts: Contact[];
  selectedId: string | null;
  onSelect: (contact: Contact) => void;
}

export function MindMap({ contacts, selectedId, onSelect }: MindMapProps) {
  return (
    <div className="relative w-full h-full bg-stone-50 rounded-lg border border-stone-200 overflow-hidden">
      {/* Center node */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
        <div className="w-10 h-10 rounded-full bg-[#EA580C] flex items-center justify-center">
          <span className="text-xs font-bold text-white">You</span>
        </div>
      </div>

      {/* Lines from center to each node */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {contacts.map(contact => (
          <line
            key={contact.id}
            x1="50%"
            y1="50%"
            x2={`${contact.mapX}%`}
            y2={`${contact.mapY}%`}
            stroke="#E7E5E4"
            strokeWidth="1.5"
          />
        ))}
      </svg>

      {/* Contact nodes */}
      {contacts.map(contact => (
        <ContactNode
          key={contact.id}
          contact={contact}
          isSelected={selectedId === contact.id}
          onClick={() => onSelect(contact)}
        />
      ))}
    </div>
  );
}
