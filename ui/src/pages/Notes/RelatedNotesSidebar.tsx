import { Note } from '@/types';

interface RelatedNotesSidebarProps {
  current: Note;
  allNotes: Note[];
  onSelect: (note: Note) => void;
}

export function RelatedNotesSidebar({ current, allNotes, onSelect }: RelatedNotesSidebarProps) {
  const related = allNotes.filter(
    n => n.id !== current.id &&
    (n.tab === current.tab || n.tags.some(t => current.tags.includes(t)))
  ).slice(0, 4);

  if (related.length === 0) return null;

  return (
    <div className="w-52 flex-shrink-0 border-l border-stone-200 bg-stone-50 p-4">
      <p className="text-xs font-semibold text-stone-500 uppercase tracking-wide mb-3">Related</p>
      <div className="space-y-2">
        {related.map(note => (
          <button
            key={note.id}
            onClick={() => onSelect(note)}
            className="w-full text-left px-3 py-2 bg-white border border-stone-200 rounded-md hover:border-stone-300 transition-colors"
          >
            <p className="text-xs font-medium text-stone-700 truncate">{note.title}</p>
            <p className="text-[10px] text-stone-400 mt-0.5 line-clamp-2">{note.preview}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
