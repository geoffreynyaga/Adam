import { getJobContexts } from '@/api/contexts.api';
import { useQuery } from '@tanstack/react-query';

export function DualJobTable() {
  const { data: contexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });

  return (
    <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-stone-100">
            <th className="text-left px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Metric</th>
            {contexts.map(ctx => (
              <th key={ctx.id} className="text-right px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">
                {ctx.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={1 + contexts.length} className="px-4 py-6 text-center text-sm text-stone-400">
              No metrics data yet.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
