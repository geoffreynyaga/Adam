import { DUMMY_USER } from '@/data/dummy';
import { SettingsRow, SettingsSection } from './SettingsSection';

import { GitHubConfigSection } from './GitHubConfigSection';
import type { JobContextSetting } from '@/types';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { getCoreSettings, getJobContexts, updateCoreSettings } from '@/api/contexts.api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function Settings() {
  const queryClient = useQueryClient();
  const { data: jobContexts = [], isLoading: contextsLoading } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const { data: coreSettings } = useQuery({
    queryKey: ['core-settings'],
    queryFn: getCoreSettings,
  });

  const saveDefaultContext = useMutation({
    mutationFn: (contextId: number) =>
      updateCoreSettings({ default_job_context: contextId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['core-settings'] });
    },
  });

  const selectedContextId = saveDefaultContext.isPending
    ? saveDefaultContext.variables
    : coreSettings?.default_job_context_id;

  return (
    <PageWrapper title="Settings" subtitle="Configure your workspace.">
      <div className="max-w-2xl space-y-6">

        {/* Profile */}
        <SettingsSection title="Profile">
          <SettingsRow label="Name" description={DUMMY_USER.name}>
            <button className="text-xs transition-colors text-ink-2 hover:text-ink">Edit</button>
          </SettingsRow>
          <SettingsRow label="Current streak" description={`${DUMMY_USER.currentStreak} days`} />
          <SettingsRow label="Longest streak" description={`${DUMMY_USER.longestStreak} days`} />
        </SettingsSection>

        {/* Job contexts */}
        <SettingsSection title="Job contexts" description="The lenses everything is filtered through.">
          {contextsLoading ? (
            [1, 2, 3].map(i => (
              <div key={i} className="h-10 mx-4 mb-2 rounded-lg bg-ink/5 animate-pulse" />
            ))
          ) : jobContexts.length === 0 ? (
            <p className="px-4 py-3 text-sm italic text-mute">No contexts configured. Add one in the admin.</p>
          ) : (
            (jobContexts as JobContextSetting[]).map(ctx => (
              <SettingsRow key={ctx.slug} label={ctx.name} description={ctx.slug}>
                <div className="flex items-center gap-3">
                  <span className="w-4 h-4 rounded-sm" style={{ backgroundColor: ctx.colorHex }} />
                  <label className="relative inline-flex h-5 w-5 items-center justify-center">
                    <input
                      type="radio"
                      name="default-job-context"
                      className="peer sr-only"
                      checked={selectedContextId === ctx.id}
                      disabled={saveDefaultContext.isPending}
                      onChange={() => saveDefaultContext.mutate(ctx.id)}
                    />
                    <span className="h-5 w-5 rounded-full border border-ink/20 bg-surface transition-colors peer-checked:border-[#D83A2E] peer-focus-visible:ring-2 peer-focus-visible:ring-orange-200" />
                    <span className="pointer-events-none absolute h-2.5 w-2.5 rounded-full bg-[#D83A2E] opacity-0 transition-opacity peer-checked:opacity-100" />
                  </label>
                </div>
              </SettingsRow>
            ))
          )}
          {saveDefaultContext.isPending || saveDefaultContext.isSuccess ? (
            <p className="px-5 py-2 text-xs text-mute">
              {saveDefaultContext.isPending ? 'Saving default context...' : 'Default context saved'}
            </p>
          ) : null}
        </SettingsSection>

        {/* Integrations */}
        <GitHubConfigSection />

        {/* Preferences */}
        <SettingsSection title="Preferences">
          <SettingsRow label="Focus timer sound" description="Play a sound when a session ends">
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" defaultChecked className="sr-only peer" />
              <div className="w-9 h-5 bg-ink/10 peer-focus:outline-none rounded-full peer peer-checked:bg-[#D83A2E] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-surface after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </label>
          </SettingsRow>
          <SettingsRow label="Daily briefing" description="Morning war room reminder at 8:00 AM">
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" defaultChecked className="sr-only peer" />
              <div className="w-9 h-5 bg-ink/10 peer-focus:outline-none rounded-full peer peer-checked:bg-[#D83A2E] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-surface after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </label>
          </SettingsRow>
        </SettingsSection>

      </div>
    </PageWrapper>
  );
}
