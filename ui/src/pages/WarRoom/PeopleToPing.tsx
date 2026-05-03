import { useQuery } from '@tanstack/react-query';
import { getFollowUps } from '@/api/people.api';

// ─── Types ───────────────────────────────────────────────────────────────────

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

type Tone = 'mist' | 'warm' | 'cool' | 'green';

const TONE_BG: Record<Tone, string> = {
  mist:  'linear-gradient(135deg, #EFE6F0, #FBE4D2)',
  warm:  'linear-gradient(135deg, #FBE4D2, #F7C9A8)',
  cool:  'linear-gradient(135deg, #E4ECF3, #D9C2E4)',
  green: 'linear-gradient(135deg, #E5EDDF, #C8DABE)',
};

const TONE_INK: Record<Tone, string> = {
  mist:  '#2A2440',
  warm:  '#A33F0D',
  cool:  '#3D3656',
  green: '#3F5944',
};

function pickTone(jobContext: string | null | undefined, name: string): Tone {
  if (jobContext === 'personal') return 'green';
  if (jobContext === 'precision_drones') return 'cool';
  if (jobContext === 'canonical') return 'warm';
  // Hash name into a tone for unattributed entries
  const sum = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  return (['mist', 'warm', 'cool', 'green'] as Tone[])[sum % 4];
}

function initial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0]!.toUpperCase() : '·';
}

interface Status {
  meta: string;
  alert: 'none' | 'amber' | 'red';
}

function getStatus(item: FollowUp): Status {
  if (!item.follow_up_at) {
    return { meta: 'no date', alert: 'none' };
  }
  const target = new Date(item.follow_up_at).getTime();
  const now = Date.now();
  const diffDays = Math.round((target - now) / 86_400_000);
  if (diffDays < -2) return { meta: `${Math.abs(diffDays)}d late`, alert: 'red' };
  if (diffDays < 0) return { meta: `${Math.abs(diffDays)}d late`, alert: 'amber' };
  if (diffDays === 0) return { meta: 'today', alert: 'amber' };
  if (diffDays === 1) return { meta: 'tomorrow', alert: 'none' };
  if (diffDays < 7) return { meta: `in ${diffDays}d`, alert: 'none' };
  return { meta: `in ${diffDays}d`, alert: 'none' };
}

// ─── Person ──────────────────────────────────────────────────────────────────

function Person({ item }: { item: FollowUp }) {
  const tone = pickTone(item.organisation?.job_context, item.contact_name);
  const status = getStatus(item);

  return (
    <button
      type="button"
      title={`${item.contact_name}${item.organisation ? ' · ' + item.organisation.name : ''}`}
      className="flex-shrink-0 flex flex-col items-center gap-2 w-[108px] px-2 py-3 rounded-[14px] border border-transparent hover:border-ink/10 hover:bg-white/55 hover:-translate-y-0.5 transition-all duration-300"
    >
      <span
        className="relative w-12 h-12 rounded-full flex items-center justify-center"
        style={{
          background: TONE_BG[tone],
          color: TONE_INK[tone],
          fontFamily: 'Fraunces, ui-serif',
          fontWeight: 500,
          fontSize: 18,
        }}
      >
        {initial(item.contact_name)}
        {status.alert !== 'none' && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] text-white font-semibold"
            style={{
              background: status.alert === 'red' ? '#DC2626' : '#D97706',
              border: '2px solid #F7F1E8',
            }}
          >
            !
          </span>
        )}
      </span>
      <span className="text-[12.5px] text-ink font-medium text-center leading-tight truncate max-w-full">
        {item.contact_name.split(' ')[0]}
      </span>
      <span
        className="text-[10px] text-mute tracking-[.04em] font-medium"
        style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
      >
        {status.meta}
      </span>
    </button>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────

export function PeopleToPing() {
  const { data: items = [], isLoading } = useQuery<FollowUp[]>({
    queryKey: ['follow-ups'],
    queryFn: getFollowUps,
  });

  if (!isLoading && !items.length) return null;

  const overdue = items.filter(i => {
    if (!i.follow_up_at) return false;
    return new Date(i.follow_up_at).getTime() < Date.now();
  }).length;

  return (
    <div className="card-frost p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="eyebrow">People to ping</p>
        {overdue > 0 && (
          <span
            className="text-[10px] tracking-[.04em] font-medium text-[#B45309]"
            style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
          >
            {overdue} overdue
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="text-xs text-mute italic">Loading…</p>
      ) : (
        <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-1 px-1 snap-x">
          {items.map(item => (
            <Person key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
