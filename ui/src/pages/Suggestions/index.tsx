import {
  MeetingSuggestion,
  approveMeetingSuggestion,
  dismissMeetingSuggestion,
  getMeetingSuggestions,
} from '@/api/calendar.api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/Button';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { format } from 'date-fns';
import { useState } from 'react';

type StatusFilter = 'pending' | 'approved' | 'dismissed' | 'all';

const FILTER_TABS: { label: string; value: StatusFilter }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Approved', value: 'approved' },
  { label: 'Dismissed', value: 'dismissed' },
  { label: 'All', value: 'all' },
];

// Group suggestions by meeting_title + meeting_date
function groupByMeeting(items: MeetingSuggestion[]): { key: string; title: string; date: string; items: MeetingSuggestion[] }[] {
  const map = new Map<string, { title: string; date: string; items: MeetingSuggestion[] }>();
  for (const s of items) {
    const key = `${s.meeting}`;
    if (!map.has(key)) {
      map.set(key, { title: s.meeting_title, date: s.meeting_date, items: [] });
    }
    map.get(key)!.items.push(s);
  }
  return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }));
}

function StatusBadge({ status }: { status: MeetingSuggestion['status'] }) {
  const classes =
    status === 'pending'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : status === 'approved'
      ? 'bg-green-50 text-green-700 border-green-200'
      : 'bg-stone-100 text-stone-400 border-stone-200';
  return (
    <span className={`text-xs px-2 py-0.5 rounded border font-medium ${classes}`}>{status}</span>
  );
}

function SuggestionRow({ suggestion }: { suggestion: MeetingSuggestion }) {
  const qc = useQueryClient();
  const [excerptOpen, setExcerptOpen] = useState(false);

  const approve = useMutation({
    mutationFn: () => approveMeetingSuggestion(suggestion.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meeting-suggestions'] }),
  });

  const dismiss = useMutation({
    mutationFn: () => dismissMeetingSuggestion(suggestion.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meeting-suggestions'] }),
  });

  const isPending = suggestion.status === 'pending';
  const busy = approve.isPending || dismiss.isPending;

  return (
    <div className="px-4 py-3 border-b border-stone-100 last:border-0">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-medium text-stone-900">{suggestion.title}</p>
            <StatusBadge status={suggestion.status} />
            {suggestion.resulting_task_id && (
              <span className="text-xs text-stone-400">Task #{suggestion.resulting_task_id}</span>
            )}
          </div>

          {suggestion.description && (
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">{suggestion.description}</p>
          )}

          {suggestion.source_excerpt && (
            <div className="mt-1.5">
              <button
                onClick={() => setExcerptOpen(v => !v)}
                className="text-xs text-stone-400 hover:text-stone-600 flex items-center gap-1 transition-colors"
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className={`transition-transform ${excerptOpen ? 'rotate-90' : ''}`}
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
                Source
              </button>
              {excerptOpen && (
                <blockquote className="mt-1 pl-2 border-l-2 border-stone-200 text-xs text-stone-500 italic leading-relaxed">
                  {suggestion.source_excerpt}
                </blockquote>
              )}
            </div>
          )}
        </div>

        {isPending && (
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Button
              size="sm"
              variant="primary"
              onClick={() => approve.mutate()}
              disabled={busy}
              className="text-xs px-2.5 py-1"
            >
              Approve
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dismiss.mutate()}
              disabled={busy}
              className="text-xs px-2.5 py-1 text-stone-400 hover:text-stone-600"
            >
              Dismiss
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function Suggestions() {
  const [filter, setFilter] = useState<StatusFilter>('pending');

  const { data: suggestions = [], isLoading } = useQuery({
    queryKey: ['meeting-suggestions', filter],
    queryFn: () => getMeetingSuggestions(filter === 'all' ? {} : { status: filter }),
  });

  const groups = groupByMeeting(suggestions);

  return (
    <PageWrapper
      title="Suggestions"
      subtitle="AI-extracted action items from meeting notes."
    >
      {/* Filter tabs */}
      <div className="flex items-center gap-0.5 bg-stone-100 rounded-md p-0.5 w-fit mb-4">
        {FILTER_TABS.map(tab => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={[
              'px-3 py-1.5 rounded text-xs font-medium capitalize transition-colors',
              tab.value === filter
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-500 hover:text-stone-700',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-40 text-sm text-stone-400">
          Loading...
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-stone-400">
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mb-3 opacity-40"
          >
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          <p className="text-sm font-medium">No {filter === 'all' ? '' : filter} suggestions</p>
          {filter === 'pending' && (
            <p className="text-xs mt-1 opacity-70">Save meeting notes to generate action items.</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(group => (
            <div key={group.key} className="bg-white rounded-lg border border-stone-200 overflow-hidden">
              {/* Meeting header */}
              <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-100 flex items-center gap-2">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-stone-400 flex-shrink-0"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span className="text-xs font-semibold text-stone-700 truncate">{group.title}</span>
                <span className="text-xs text-stone-400 flex-shrink-0">
                  {format(new Date(group.date), 'dd MMM yyyy')}
                </span>
                <span className="ml-auto text-xs text-stone-400 flex-shrink-0">
                  {group.items.length} item{group.items.length !== 1 ? 's' : ''}
                </span>
              </div>

              {/* Suggestion rows */}
              <div>
                {group.items.map(s => (
                  <SuggestionRow key={s.id} suggestion={s} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
