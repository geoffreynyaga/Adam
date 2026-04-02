import { motion } from 'framer-motion';
import { Contact } from '@/types';
import { Avatar } from '@/components/ui/Avatar';
import { JobContextLabel } from '@/components/ui/JobContextLabel';
import { RelationshipStrengthBar } from './RelationshipStrengthBar';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

interface PersonDetailPanelProps {
  contact: Contact;
  onClose: () => void;
}

const interactionIcons: Record<string, string> = {
  call: '📞',
  email: '✉',
  meeting: '🤝',
  message: '💬',
  no_response: '—',
};

export function PersonDetailPanel({ contact, onClose }: PersonDetailPanelProps) {
  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      className="w-80 flex-shrink-0 bg-white border-l border-stone-200 flex flex-col h-full overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-start justify-between p-5 border-b border-stone-100">
        <div className="flex items-center gap-3">
          <Avatar initials={contact.initials} size="lg" />
          <div>
            <p className="font-semibold text-stone-900">{contact.name}</p>
            <p className="text-xs text-stone-400">{contact.org}</p>
            <JobContextLabel context={contact.jobContext} className="mt-0.5" />
          </div>
        </div>
        <button onClick={onClose} className="text-stone-400 hover:text-stone-700 transition-colors p-1">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
        </button>
      </div>

      {/* Score */}
      <div className="px-5 py-4 border-b border-stone-100">
        <p className="text-xs text-stone-400 mb-2 uppercase tracking-wide font-medium">Relationship</p>
        <RelationshipStrengthBar score={contact.relationshipScore} strength={contact.relationshipStrength} />
        <p className="text-xs text-stone-400 mt-2">Last contact: {formatDate(contact.lastContactDate)}</p>
        {contact.followUpDueDate && (
          <p className="text-xs text-[#D97706] mt-0.5">Follow up by: {formatDate(contact.followUpDueDate)}</p>
        )}
      </div>

      {/* Timeline */}
      <div className="px-5 py-4 flex-1">
        <p className="text-xs text-stone-400 mb-3 uppercase tracking-wide font-medium">Timeline</p>
        <div className="space-y-3">
          {contact.interactionTimeline.slice(0, 5).map(interaction => (
            <div key={interaction.id} className="flex gap-3">
              <span className="text-base flex-shrink-0">{interactionIcons[interaction.type] || '•'}</span>
              <div>
                <p className="text-xs font-medium text-stone-700">{formatDate(interaction.date)}</p>
                <p className="text-xs text-stone-500">{interaction.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 py-4 border-t border-stone-100 flex gap-2">
        <Button size="sm" className="flex-1">Log interaction</Button>
        <Button variant="ghost" size="sm" className="flex-1">Draft message</Button>
      </div>
    </motion.div>
  );
}
