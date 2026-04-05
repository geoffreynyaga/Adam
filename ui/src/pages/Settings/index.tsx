import { DUMMY_INTEGRATIONS, DUMMY_JOB_CONTEXTS, DUMMY_USER } from '@/data/dummy';
import { SettingsRow, SettingsSection } from './SettingsSection';

import { IntegrationStatus } from './IntegrationStatus';
import { PageWrapper } from '@/components/layout/PageWrapper';

export function Settings() {
  return (
    <PageWrapper title="Settings" subtitle="Configure your workspace.">
      <div className="max-w-2xl space-y-6">

        {/* Profile */}
        <SettingsSection title="Profile">
          <SettingsRow label="Name" description={DUMMY_USER.name}>
            <button className="text-xs text-stone-500 hover:text-stone-800 transition-colors">Edit</button>
          </SettingsRow>
          <SettingsRow label="Current streak" description={`${DUMMY_USER.currentStreak} days`} />
          <SettingsRow label="Longest streak" description={`${DUMMY_USER.longestStreak} days`} />
        </SettingsSection>

        {/* Job contexts */}
        <SettingsSection title="Job contexts" description="The three lenses everything is filtered through.">
          {DUMMY_JOB_CONTEXTS.map(ctx => (
            <SettingsRow key={ctx.slug} label={ctx.name} description={ctx.slug}>
              <span className="w-4 h-4 rounded-sm" style={{ backgroundColor: ctx.colorHex }} />
            </SettingsRow>
          ))}
        </SettingsSection>

        {/* Integrations */}
        <SettingsSection title="Integrations">
          {DUMMY_INTEGRATIONS.map(integration => (
            <IntegrationStatus key={integration.name} integration={integration} />
          ))}
        </SettingsSection>

        {/* Preferences */}
        <SettingsSection title="Preferences">
          <SettingsRow label="Focus timer sound" description="Play a sound when a session ends">
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" defaultChecked className="sr-only peer" />
              <div className="w-9 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:bg-[#EA580C] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </label>
          </SettingsRow>
          <SettingsRow label="Daily briefing" description="Morning war room reminder at 8:00 AM">
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" defaultChecked className="sr-only peer" />
              <div className="w-9 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:bg-[#EA580C] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </label>
          </SettingsRow>
        </SettingsSection>

      </div>
    </PageWrapper>
  );
}
