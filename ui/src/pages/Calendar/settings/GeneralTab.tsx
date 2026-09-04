import { getCalendarSettings, updateCalendarSettings } from '@/api/calendar.api';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getJobContexts } from '@/api/contexts.api';

export function GeneralTab() {
  const qc = useQueryClient();
  const [defaultContextId, setDefaultContextId] = useState<number | null>(null);
  const [defaultCalendarId, setDefaultCalendarId] = useState('');
  const [saved, setSaved] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['calendar-settings'],
    queryFn: getCalendarSettings,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  useEffect(() => {
    if (settings !== undefined) {
      setDefaultContextId(settings.default_job_context_id);
      setDefaultCalendarId(settings.default_device_calendar_id ?? '');
    }
  }, [settings?.default_device_calendar_id, settings?.default_job_context_id]);

  const save = useMutation({
    mutationFn: () =>
      updateCalendarSettings({
        default_job_context: defaultContextId,
        default_device_calendar_id: defaultCalendarId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-settings'] });
      qc.invalidateQueries({ queryKey: ['calendar-meetings'] });
      qc.invalidateQueries({ queryKey: ['calendar-staged-events'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">
            Default calendar
          </p>
          <p className="mt-0.5 text-[11px] text-stone-400">
            The web calendar opens filtered to this device calendar.
          </p>
        </div>
        <select
          value={defaultCalendarId}
          onChange={e => setDefaultCalendarId(e.target.value)}
          className="w-full rounded-lg border border-stone-200 bg-surface px-2.5 py-1.5 text-xs text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
        >
          <option value="">All synced calendars</option>
          {(settings?.available_calendars ?? []).map(calendar => (
            <option key={calendar.id} value={calendar.id}>
              {calendar.title}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-1.5">
          <p
            className="text-[10px] font-bold uppercase tracking-widest text-stone-400"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            Default job context for meeting notes
          </p>
          <p
            className="mt-0.5 text-[11px] text-stone-400"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            Pre-selected context when adding notes to a staged calendar event.
          </p>
        </div>

        <div className="flex items-center gap-2 mt-1">
          <select
            value={String(defaultContextId ?? '')}
            onChange={e => setDefaultContextId(e.target.value ? Number(e.target.value) : null)}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-surface px-2.5 py-1.5 text-xs text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            <option value="">None</option>
            {jobContexts.map(ctx => (
              <option key={ctx.id} value={ctx.id}>
                {ctx.name}
              </option>
            ))}
          </select>

          <button
              onClick={() => save.mutate()}
            disabled={save.isPending}
            className="flex-shrink-0 rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink-2 disabled:opacity-40"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {save.isPending ? 'Saving...' : saved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
