import { UserProfile } from '@/types';
import { ProgressBar } from '@/components/ui/ProgressBar';

interface XPBarProps {
  user: UserProfile;
}

export function XPBar({ user }: XPBarProps) {
  const pct = Math.round((user.xp / (user.xp + user.xpToNextLevel)) * 100);

  return (
    <div className="bg-white border border-stone-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-[#EA580C] flex items-center justify-center text-white text-xs font-bold">
            {user.level}
          </span>
          <span className="text-sm font-semibold text-stone-900">Level {user.level}</span>
        </div>
        <span className="text-xs text-stone-400">{user.xp} / {user.xp + user.xpToNextLevel} XP</span>
      </div>
      <ProgressBar value={pct} />
      <p className="text-xs text-stone-400 mt-1.5">{user.xpToNextLevel} XP to level {user.level + 1}</p>
    </div>
  );
}
