import { DistractionType } from '@/types';

interface DistractionPickerProps {
  onLog: (type: DistractionType) => void;
}

const distractions: { type: DistractionType; label: string; emoji: string }[] = [
  { type: 'youtube', label: 'YouTube', emoji: '▶' },
  { type: 'phone_call', label: 'Phone call', emoji: '📞' },
  { type: 'social_media', label: 'Social media', emoji: '📱' },
  { type: 'procrastination', label: 'Procrastination', emoji: '🌀' },
  { type: 'other', label: 'Other', emoji: '•' },
];

export function DistractionPicker({ onLog }: DistractionPickerProps) {
  return (
    <div>
      <p className="text-xs text-stone-400 mb-2 text-center">Log a distraction</p>
      <div className="flex gap-2 flex-wrap justify-center">
        {distractions.map(({ type, label, emoji }) => (
          <button
            key={type}
            onClick={() => onLog(type)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-stone-600 bg-white border border-stone-200 rounded-md hover:border-stone-300 hover:bg-stone-50 transition-colors"
          >
            <span>{emoji}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
