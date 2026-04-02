import { DUMMY_STALE_ITEMS } from '@/data/dummy';
import { StaleItemRow } from '@/components/tasks/StaleItemRow';

export function StaleItemsSection() {
  if (!DUMMY_STALE_ITEMS.length) return null;

  return (
    <div>
      {/* Section header — amber, urgent */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="flex-shrink-0">
            <path d="M7 1L13 12H1L7 1z" stroke="#D97706" strokeWidth="1.5" strokeLinejoin="round" />
            <line x1="7" y1="5" x2="7" y2="8.5" stroke="#D97706" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="7" cy="10.5" r="0.75" fill="#D97706" />
          </svg>
          <p
            className="text-[10px] font-bold uppercase tracking-widest text-[#D97706]"
            style={{ fontFamily: 'Syne, ui-sans-serif' }}
          >
            Going stale
          </p>
          <span className="text-[10px] font-bold text-[#D97706] bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
            {DUMMY_STALE_ITEMS.length}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {DUMMY_STALE_ITEMS.map(item => (
          <StaleItemRow key={item.taskId} item={item} />
        ))}
      </div>
    </div>
  );
}
