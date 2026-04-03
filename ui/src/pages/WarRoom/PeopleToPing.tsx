import { useQuery } from '@tanstack/react-query';
import { getFollowUps } from '@/api/people.api';
import { CountdownTimer } from '@/components/ui/CountdownTimer';
import { SectionHeader } from '@/components/ui/SectionHeader';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FollowUp {
  id: string;
  contact_name: string;
  contact_handle: string | null;
  organisation: { id: string; name: string; colour: string; job_context: string } | null;
  interaction_type: string;
  summary: string;
  occurred_at: string;
  follow_up_at: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isToday(dateStr: string): boolean {
  const d = new Date(dateStr);
  const now = new Date();
  return d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate();
}

function DueDisplay({ followUpAt }: { followUpAt: string | null }) {
  if (!followUpAt) {
    return <span className="text-[10px] text-stone-400">no date set</span>;
  }

  // Due today or already overdue — live ticking countdown
  if (isToday(followUpAt) || new Date(followUpAt) < new Date()) {
    return <CountdownTimer deadline={followUpAt} />;
  }

  // Future — plain day count is clearer than an animating timer
  const days = Math.ceil((new Date(followUpAt).getTime() - Date.now()) / 86400000);
  return (
    <span className="text-[10px] text-stone-400">in {days}d</span>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

function PingCard({ item }: { item: FollowUp }) {
  const orgColour = item.organisation?.colour ?? '#6B7280';

  return (
    <div className="bg-white border border-stone-200 rounded-xl px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900 leading-tight"
          style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          {item.contact_name}
        </p>
        <div className="flex-shrink-0 mt-0.5">
          <DueDisplay followUpAt={item.follow_up_at} />
        </div>
      </div>

      {item.organisation && (
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: orgColour }} />
          <p className="text-xs text-stone-400 truncate">{item.organisation.name}</p>
        </div>
      )}

      <div className="flex items-center gap-2 mt-2">
        <span className="text-[10px] font-medium text-stone-400 border border-stone-200 rounded px-1.5 py-0.5">
          {item.interaction_type}
        </span>
        {item.summary && (
          <p className="text-[11px] text-stone-400 truncate">{item.summary}</p>
        )}
      </div>
    </div>
  );
}

// ─── Section ──────────────────────────────────────────────────────────────────

export function PeopleToPing() {
  const { data: items = [], isLoading } = useQuery<FollowUp[]>({
    queryKey: ['follow-ups'],
    queryFn: getFollowUps,
  });

  if (isLoading) return (
    <div>
      <SectionHeader title="People to ping" />
      <p className="text-xs text-stone-400">Loading…</p>
    </div>
  );

  if (!items.length) return null;

  return (
    <div>
      <SectionHeader title="People to ping" />
      <div className="space-y-2">
        {items.map(item => (
          <PingCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}
