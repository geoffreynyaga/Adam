import { Achievement } from '@/types';
import { cn } from '@/lib/utils';

interface AchievementsGridProps {
  achievements: Achievement[];
}

export function AchievementsGrid({ achievements }: AchievementsGridProps) {
  return (
    <div className="grid grid-cols-4 gap-3">
      {achievements.map(a => (
        <div
          key={a.id}
          className={cn(
            'bg-surface border rounded-lg p-3 flex flex-col items-center text-center gap-1.5',
            a.status === 'earned' ? 'border-ink/15' : 'border-ink/10 opacity-40'
          )}
        >
          <span className="text-2xl">{a.icon}</span>
          <p className="text-xs font-medium text-ink leading-tight">{a.label}</p>
          <p className="text-[10px] text-mute leading-tight">{a.description}</p>
          {a.status === 'earned' && a.earnedAt && (
            <p className="text-[10px] text-[#D83A2E]">{new Date(a.earnedAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</p>
          )}
        </div>
      ))}
    </div>
  );
}
