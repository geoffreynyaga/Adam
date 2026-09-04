import { FocusSession } from '@/types';
import { Button } from '@/components/ui/Button';
import { formatMinutes } from '@/lib/datetime';

interface SessionReportCardProps {
  session: FocusSession;
  taskTitle: string;
  onDone: () => void;
}

export function SessionReportCard({ session, taskTitle, onDone }: SessionReportCardProps) {
  const totalDistractions = session.distractions.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="bg-surface border border-stone-200 rounded-lg p-6 max-w-sm mx-auto text-center">
      <div className="w-12 h-12 rounded-full bg-[#D83A2E]/10 flex items-center justify-center mx-auto mb-4">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#D83A2E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <p className="font-semibold text-stone-900 mb-1">Session complete</p>
      <p className="text-xs text-stone-400 mb-5">{taskTitle}</p>

      <div className="grid grid-cols-3 gap-3 mb-5">
        <div>
          <p className="text-lg font-bold text-stone-900">{formatMinutes(session.actualMinutes)}</p>
          <p className="text-xs text-stone-400">focused</p>
        </div>
        <div>
          <p className="text-lg font-bold text-stone-900">+{session.xpEarned}</p>
          <p className="text-xs text-stone-400">XP</p>
        </div>
        <div>
          <p className="text-lg font-bold text-stone-900">{totalDistractions}</p>
          <p className="text-xs text-stone-400">distractions</p>
        </div>
      </div>

      <Button onClick={onDone} className="w-full">Done</Button>
    </div>
  );
}
