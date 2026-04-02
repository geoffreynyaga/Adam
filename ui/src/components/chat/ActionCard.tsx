import { ActionCardData } from '@/types';
import { Button } from '@/components/ui/Button';
import { JobContextLabel } from '@/components/ui/JobContextLabel';
import { formatMinutes } from '@/lib/utils';

interface ActionCardProps {
  data: ActionCardData;
}

export function ActionCard({ data }: ActionCardProps) {
  if (data.type === 'task_created' && data.task) {
    const { task } = data;
    return (
      <div className="bg-stone-50 border border-stone-200 rounded-lg px-4 py-3">
        <p className="text-xs font-semibold text-[#EA580C] mb-1.5">Task created</p>
        <p className="text-sm font-medium text-stone-900">{task.title}</p>
        <div className="flex items-center gap-2 mt-1">
          <JobContextLabel context={task.jobContext} />
          <span className="text-xs text-stone-400">{formatMinutes(task.estimatedMinutes)}</span>
        </div>
      </div>
    );
  }

  if (data.type === 'draft_message' && data.draftText) {
    return (
      <div className="bg-stone-50 border border-stone-200 rounded-lg px-4 py-3">
        <p className="text-xs font-semibold text-stone-500 mb-1.5">Draft message</p>
        <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">{data.draftText}</p>
        <div className="flex gap-2 mt-3">
          <Button size="sm" variant="secondary">Copy</Button>
          <Button size="sm" variant="ghost">Dismiss</Button>
        </div>
      </div>
    );
  }

  return null;
}
