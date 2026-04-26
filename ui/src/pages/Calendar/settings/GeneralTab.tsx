import { getCalendarSettings, updateCalendarSettings } from '@/api/calendar.api';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getJobContexts } from '@/api/contexts.api';

export function GeneralTab() {
  const qc = useQueryClient();
  const [defaultContextId, setDefaultContextId] = useState<number | null>(null);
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
    }
  }, [settings?.default_job_context_id]);

  const save = useMutation({
    mutationFn: (contextId: number | null) =>
      updateCalendarSettings({ default_job_context: contextId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar-settings'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5">
          <p
            className="text-[10px] font-bold uppercase tracking-widest text-stone-400"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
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
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 transition-colors focus:border-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-200"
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
            onClick={() => save.mutate(defaultContextId)}
            disabled={save.isPending}
            className="flex-shrink-0 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-stone-700 disabled:opacity-40"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            {save.isPending ? 'Saving...' : saved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
