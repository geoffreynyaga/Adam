import type { DistractionType } from '@/types';

interface DistractionPickerProps {
  onLog: (type: DistractionType) => void;
}

const DISTRACTIONS: { type: DistractionType; label: string; tooltip?: string }[] = [
  { type: 'mattermost', label: 'Mattermost' },
  { type: 'phone', label: 'Phone' },
  { type: 'email', label: 'Email' },
  { type: 'social_media', label: 'Social media' },
  { type: 'person', label: 'Person' },
  { type: 'hunger', label: 'Hunger' },
  { type: 'fatigue', label: 'Fatigue' },
  { type: 'anxiety', label: 'Anxiety' },
  {
    type: 'hyperfocus_drift',
    label: 'Got pulled into another task',
    tooltip: 'Different from getting distracted by Mattermost. You went DEEPER into something else.',
  },
  { type: 'environment', label: 'Environment' },
  { type: 'other', label: 'Other' },
];

export function DistractionPicker({ onLog }: DistractionPickerProps) {
  return (
    <div>
      <p className="mb-2 text-xs text-center text-stone-400">Log a distraction</p>
      <div className="flex flex-wrap justify-center gap-2">
        {DISTRACTIONS.map(({ type, label, tooltip }) => (
          <button
            key={type}
            onClick={() => onLog(type)}
            title={tooltip}
            className="px-3 py-1.5 text-xs text-stone-600 bg-surface border border-stone-200 rounded-md hover:border-stone-300 hover:bg-stone-50 transition-colors"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
