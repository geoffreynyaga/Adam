import { DUMMY_DUAL_JOB_ROWS } from '@/data/dummy';

export function DualJobTable() {
  return (
    <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-stone-100">
            <th className="text-left px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Metric</th>
            <th className="text-right px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Job A</th>
            <th className="text-right px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Job B</th>
            <th className="text-right px-4 py-2.5 text-xs font-semibold text-stone-500 uppercase tracking-wide">Personal</th>
          </tr>
        </thead>
        <tbody>
          {DUMMY_DUAL_JOB_ROWS.map((row, i) => (
            <tr key={i} className="border-b border-stone-50 last:border-0">
              <td className="px-4 py-2.5 text-stone-700">{row.metric}</td>
              <td className="px-4 py-2.5 text-right text-stone-900 font-medium">{row.canonical}</td>
              <td className="px-4 py-2.5 text-right text-stone-900 font-medium">{row.precisionDrones}</td>
              <td className="px-4 py-2.5 text-right text-stone-900 font-medium">{row.personal}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
