import { JobContext } from '@/types';
import { jobContextLabel } from '@/lib/utils';

interface JobContextLabelProps {
  context: JobContext;
  className?: string;
}

export function JobContextLabel({ context, className = '' }: JobContextLabelProps) {
  return (
    <span className={`text-xs text-stone-400 font-medium ${className}`}>
      {jobContextLabel(context)}
    </span>
  );
}
