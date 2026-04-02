import { Note, NoteTab } from '@/types';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/utils';

interface NoteListProps {
  notes: Note[];
  activeTab: NoteTab;
  selectedId: string | null;
  onTabChange: (tab: NoteTab) => void;
  onSelect: (note: Note) => void;
}

const tabs: { key: NoteTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'canonical', label: 'Job A' },
  { key: 'drones', label: 'Job B' },
  { key: 'personal', label: 'Personal' },
  { key: 'people', label: 'People' },
  { key: 'learning', label: 'Learning' },
];

export function NoteList({ notes, activeTab, selectedId, onTabChange, onSelect }: NoteListProps) {
  const filtered = activeTab === 'all' ? notes : notes.filter(n => n.tab === activeTab);

  return (
    <div className="w-64 flex-shrink-0 border-r border-stone-200 flex flex-col bg-white">
      {/* Tab bar */}
      <div className="flex gap-1 p-2 flex-wrap border-b border-stone-100">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => onTabChange(key)}
            className={cn(
              'px-2 py-1 text-xs rounded font-medium transition-colors',
              activeTab === key ? 'bg-stone-900 text-white' : 'text-stone-500 hover:text-stone-900'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Note list */}
      <div className="flex-1 overflow-y-auto">
        {filtered.map(note => (
          <div
            key={note.id}
            onClick={() => onSelect(note)}
            className={cn(
              'px-4 py-3 cursor-pointer border-b border-stone-50 transition-colors',
              selectedId === note.id ? 'bg-stone-50' : 'hover:bg-stone-50'
            )}
          >
            <p className="text-sm font-medium text-stone-800 truncate">{note.title}</p>
            <p className="text-xs text-stone-400 mt-0.5 line-clamp-2 leading-snug">{note.preview}</p>
            <p className="text-[10px] text-stone-300 mt-1.5">{formatDate(note.updatedAt)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
