import { ReactNode } from 'react';

interface SettingsSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  return (
    <div className="bg-surface border border-ink/15 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-ink/10">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {description && <p className="text-xs text-mute mt-0.5">{description}</p>}
      </div>
      <div className="divide-y divide-stone-50">
        {children}
      </div>
    </div>
  );
}

interface SettingsRowProps {
  label: string;
  description?: string;
  children?: ReactNode;
}

export function SettingsRow({ label, description, children }: SettingsRowProps) {
  return (
    <div className="flex items-center justify-between px-5 py-3.5 gap-4">
      <div>
        <p className="text-sm text-ink">{label}</p>
        {description && <p className="text-xs text-mute mt-0.5">{description}</p>}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}
