import { FieldLabel, PrimaryButton, SelectInput } from './_atoms';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { financeApi } from '@/api/finance.api';
import { getJobContexts } from '@/api/contexts.api';

export function GeneralTab() {
  const qc = useQueryClient();
  const [defaultContext, setDefaultContext] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['finance', 'settings'],
    queryFn: financeApi.getSettings,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  useEffect(() => {
    if (settings !== undefined) {
      setDefaultContext(settings.default_context);
    }
  }, [settings?.default_context]);

  const mutation = useMutation({
    mutationFn: (contextId: number | null) =>
      financeApi.updateSettings({ default_context: contextId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance', 'settings'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <FieldLabel hint="When no @mention or context pill signals a specific job context, this is the fallback for all finance captures. Personal is a safe default.">
          Default job context for finance
        </FieldLabel>
        <SelectInput
          value={String(defaultContext ?? '')}
          onChange={v => setDefaultContext(v ? Number(v) : null)}
        >
          <option value="">Personal (system fallback)</option>
          {(jobContexts as { id: number; name: string; slug: string }[]).map(ctx => (
            <option key={ctx.id} value={ctx.id}>
              {ctx.name}
            </option>
          ))}
        </SelectInput>
        <div className="mt-3 flex items-center gap-3">
          <PrimaryButton
            onClick={() => mutation.mutate(defaultContext)}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Saving...' : 'Save'}
          </PrimaryButton>
          {saved && (
            <span className="text-xs text-stone-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              Saved.
            </span>
          )}
        </div>
      </div>

      <div className="border-t border-stone-100 pt-4">
        <p className="text-xs text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          <strong className="text-stone-600">Context resolution priority:</strong> explicit mention of a context name in the note &gt;
          envelope's commitment context &gt; context pill or @mention &gt; this default.
        </p>
      </div>
    </div>
  );
}
