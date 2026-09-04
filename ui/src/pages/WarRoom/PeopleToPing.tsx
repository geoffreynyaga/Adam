import { useQuery } from '@tanstack/react-query';

import { getFollowUps } from '@/api/people.api';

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

interface Status {
  meta: string;
  late: boolean;
}

function getStatus(item: FollowUp): Status {
  if (!item.follow_up_at) return { meta: 'no date set', late: false };
  const diffDays = Math.round((new Date(item.follow_up_at).getTime() - Date.now()) / 86_400_000);
  if (diffDays < 0) {
    const n = Math.abs(diffDays);
    return { meta: n === 1 ? '1 day past' : `${n} days past`, late: true };
  }
  if (diffDays === 0) return { meta: 'today', late: false };
  if (diffDays === 1) return { meta: 'tomorrow', late: false };
  return { meta: `in ${diffDays} days`, late: false };
}

export function PeopleToPing() {
  const { data: items = [], isLoading } = useQuery<FollowUp[]>({
    queryKey: ['follow-ups'],
    queryFn: getFollowUps,
  });

  if (!isLoading && !items.length) return null;

  return (
    <section>
      <h2 className="mb-3 text-[13px] font-medium text-ink-2">People</h2>

      {isLoading && <div className="h-10 w-1/3 bg-paper-2" />}

      {!isLoading &&
        items.map((item) => {
          const status = getStatus(item);
          return (
            <div
              key={item.id}
              className="grid grid-cols-[1fr_auto] items-baseline gap-x-5 border-t border-rule py-3"
            >
              <p className="min-w-0 truncate text-[15px] font-medium text-sumi">
                {item.contact_name}
                {item.organisation && (
                  <span className="font-normal text-ink-2"> · {item.organisation.name}</span>
                )}
              </p>
              <p
                className={`measure text-[13px] ${status.late ? 'text-primary' : 'text-ink-2'}`}
              >
                {status.meta}
              </p>
            </div>
          );
        })}
    </section>
  );
}
