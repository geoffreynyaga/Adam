import { DUMMY_CALENDAR_EVENTS } from '@/data/dummy';
import { SectionHeader } from '@/components/ui/SectionHeader';

const contextColors: Record<string, string> = {
  canonical: 'bg-blue-100 text-blue-700',
  precision_drones: 'bg-green-100 text-green-700',
  personal: 'bg-purple-100 text-purple-700',
};

export function CalendarPreview() {
  return (
    <div>
      <SectionHeader title="Today" />
      <div className="space-y-1.5">
        {DUMMY_CALENDAR_EVENTS.map(event => (
          <div key={event.id} className="flex items-center gap-3 bg-white border border-stone-200 rounded-md px-3 py-2">
            <span className="text-xs text-stone-400 w-10 flex-shrink-0">{event.startTime}</span>
            <span className="flex-1 text-sm text-stone-800 truncate">{event.title}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded ${contextColors[event.jobContext] || 'bg-stone-100 text-stone-500'}`}>
              {event.jobContext === 'canonical' ? 'Job A' : event.jobContext === 'precision_drones' ? 'Job B' : 'Personal'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
