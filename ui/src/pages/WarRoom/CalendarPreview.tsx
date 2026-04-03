import { DUMMY_CALENDAR_EVENTS } from '@/data/dummy';
import { SectionHeader } from '@/components/ui/SectionHeader';

const contextLabel: Record<string, string> = {
  canonical: 'Job A',
  precision_drones: 'Job B',
  personal: 'Personal',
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
            <span className="text-xs text-stone-400">
              {contextLabel[event.jobContext] ?? event.jobContext}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
