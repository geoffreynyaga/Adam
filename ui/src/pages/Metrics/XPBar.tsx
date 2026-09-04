import { UserProfile } from '@/types';
import { ProgressBar } from '@/components/ui/ProgressBar';

interface XPBarProps {
  user: UserProfile;
}

export function XPBar({ user }: XPBarProps) {
  const pct = Math.round((user.xp / (user.xp + user.xpToNextLevel)) * 100);

  return (
    <div className="bg-surface border border-ink/15 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-[#D83A2E] flex items-center justify-center text-white text-xs font-bold">
            {user.level}
          </span>
          <span className="text-sm font-semibold text-ink">Level {user.level}</span>
        </div>
        <span className="text-xs text-mute">{user.xp} / {user.xp + user.xpToNextLevel} XP</span>
      </div>
      <ProgressBar value={pct} />
      <p className="text-xs text-mute mt-1.5">{user.xpToNextLevel} XP to level {user.level + 1}</p>
    </div>
  );
}
