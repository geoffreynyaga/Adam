import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Circle,
  CircleX,
  GitMerge,
  GitPullRequestClosed,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import {
  getGitHubActivity,
  getGitHubPRComments,
  getGitHubIssueComments,
  triggerGitHubSync,
  type GitHubComment,
  type LinkedTask,
  type GitHubPRItem,
  type GitHubIssueItem,
} from '@/api/integrations.api';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { Button } from '@/components/ui/Button';
import { Markdown } from '@/components/ui/Markdown';

const COMMENTS_STALE_MS = 2 * 60 * 1000; // 2 min in-memory cache — free re-click speed
const EMPTY_PRS: GitHubPRItem[] = [];
const EMPTY_ISSUES: GitHubIssueItem[] = [];

// ─── Types ────────────────────────────────────────────────────────────────────

type ItemType = 'pr' | 'issue';
type FilterTab = 'all' | 'prs' | 'issues';

interface SelectedItem {
  type: ItemType;
  data: GitHubPRItem | GitHubIssueItem;
}

interface SelectionParam {
  type: ItemType;
  number: number;
  repoName: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return 'never';
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor(diff / 3600000);
  const minutes = Math.floor(diff / 60000);
  if (days > 30) return `${Math.floor(days / 30)}mo ago`;
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
}

function prNumber(item: SelectedItem): number {
  return item.type === 'pr'
    ? (item.data as GitHubPRItem).pr_number
    : (item.data as GitHubIssueItem).issue_number;
}

function itemNumber(type: ItemType, item: GitHubPRItem | GitHubIssueItem): number {
  return type === 'pr'
    ? (item as GitHubPRItem).pr_number
    : (item as GitHubIssueItem).issue_number;
}

function parseNumberParam(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function parseSelectionParams(
  repoName: string | null,
  prParam: string | null,
  issueParam: string | null,
): SelectionParam | null {
  const prNumber = parseNumberParam(prParam);
  if (prNumber !== null) {
    return { type: 'pr', number: prNumber, repoName };
  }

  const issueNumber = parseNumberParam(issueParam);
  if (issueNumber !== null) {
    return { type: 'issue', number: issueNumber, repoName };
  }

  return null;
}

// ─── Stat tile ────────────────────────────────────────────────────────────────

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 bg-surface rounded-lg border border-ink/10">
      <span className="text-xl font-bold text-ink tabular-nums">{value}</span>
      <span className="text-xs text-mute">{label}</span>
    </div>
  );
}

// ─── Type badge ───────────────────────────────────────────────────────────────

function TypeBadge({ type }: { type: ItemType }) {
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
      type === 'pr'
        ? 'bg-ink/5 text-ink-2'
        : 'bg-ink/5 text-ink-2'
    }`}>
      {type === 'pr' ? 'PR' : 'Issue'}
    </span>
  );
}

function TerminalAttentionMark({ label, merged }: { label: string; merged: boolean }) {
  const BaseIcon = merged ? GitMerge : GitPullRequestClosed;

  return (
    <span
      className="relative inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#B45309]/10 text-[#8A3D06]"
      title={`${label} with open related tasks`}
      aria-label={`${label} with open related tasks`}
    >
      <BaseIcon size={13} strokeWidth={2.3} aria-hidden="true" />
      <span className="absolute -right-1 -top-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-surface">
        <CircleX size={13} className="text-[#B42318]" strokeWidth={2.8} aria-hidden="true" />
      </span>
    </span>
  );
}

// ─── Item row ─────────────────────────────────────────────────────────────────

function ItemRow({
  type,
  item,
  selected,
  onClick,
}: {
  type: ItemType;
  item: GitHubPRItem | GitHubIssueItem;
  selected: boolean;
  onClick: () => void;
}) {
  const number = type === 'pr'
    ? (item as GitHubPRItem).pr_number
    : (item as GitHubIssueItem).issue_number;
  const relatedTasks = item.related_tasks ?? [];
  const activeRelatedCount = relatedTasks.filter(task => task.status === 'active').length;
  const terminalLabel = item.attention_label ?? (
    type === 'pr' && (item as GitHubPRItem).is_merged
      ? 'Merged'
      : item.state === 'closed'
        ? 'Closed'
        : null
  );
  const needsAttention = item.requires_attention;

  return (
    <button
      onClick={onClick}
      className={`relative w-full border-b border-stone-50 px-4 py-3 text-left transition-colors ${
        selected
          ? 'bg-orange-50'
          : needsAttention
            ? 'bg-[#B42318]/[0.04] hover:bg-[#B42318]/[0.07]'
            : 'hover:bg-surface'
      }`}
    >
      {needsAttention && (
        <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[#B42318]" aria-hidden="true" />
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {needsAttention && (
              <TerminalAttentionMark
                label={terminalLabel ?? 'Closed'}
                merged={type === 'pr' && (item as GitHubPRItem).is_merged}
              />
            )}
            <TypeBadge type={type} />
            <span className="text-xs text-mute tabular-nums">#{number}</span>
            {terminalLabel && (
              <span className="rounded bg-[#B45309]/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#8A3D06]">
                {terminalLabel}
              </span>
            )}
            {item.has_suggestion && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#D83A2E] flex-shrink-0" title="New activity needs response" />
            )}
          </div>
          <p className="text-sm text-ink font-medium leading-snug line-clamp-2">{item.title}</p>
          <p className="text-xs text-mute mt-1 truncate">{item.repo_name}</p>
          {terminalLabel && activeRelatedCount > 0 && (
            <p className="mt-1 text-[11px] font-medium text-[#8A3D06]">
              {activeRelatedCount} task{activeRelatedCount === 1 ? '' : 's'} still open
            </p>
          )}
        </div>
        <div className="flex-shrink-0 text-right">
          <p className="text-xs text-mute">{timeAgo(item.last_activity_at)}</p>
          {item.context_name && (
            <p className="text-[10px] text-mute mt-1">{item.context_name}</p>
          )}
        </div>
      </div>
    </button>
  );
}

// ─── Comments section ─────────────────────────────────────────────────────────

const proseClasses =
  'prose prose-stone prose-sm max-w-none ' +
  'prose-p:my-1.5 prose-headings:mb-2 prose-headings:mt-3 ' +
  'first:prose-headings:mt-0 prose-ul:my-1.5 prose-ol:my-1.5 ' +
  'prose-li:my-0.5 prose-code:text-[0.85em] prose-pre:text-xs';

function Md({ children }: { children: string }) {
  return (
    <Markdown className={proseClasses} style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
      {children}
    </Markdown>
  );
}

function CommentBubble({ comment }: { comment: GitHubComment }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-ink-2" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          @{comment.author}
        </span>
        {comment.created_at && (
          <span className="text-[10px] text-mute">{timeAgo(comment.created_at)}</span>
        )}
      </div>
      <div className="bg-surface rounded-lg px-3 py-2.5 border border-ink/10">
        <Md>{comment.body}</Md>
      </div>
    </div>
  );
}

function RelatedTasksHeader({ tasks }: { tasks: LinkedTask[] }) {
  const navigate = useNavigate();
  if (!tasks.length) return null;

  const visible = tasks.slice(0, 3);
  const extra = tasks.length - visible.length;

  return (
    <div className="mt-3 border-t border-ink/10 pt-3">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-mute">
          Related tasks
          <span className="ml-1.5 font-normal tracking-normal text-mute">{tasks.length}</span>
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        {visible.map(task => (
          <button
            key={task.id}
            type="button"
            onClick={() => navigate(`/ui/tasks/?task=${task.id}`)}
            className="flex min-w-0 items-center gap-2 rounded bg-ink/5 px-2 py-1.5 text-left text-[11px] text-ink-2 transition-colors hover:bg-ink/10 hover:text-ink"
            title={task.title}
          >
            {task.status === 'completed' ? (
              <CheckCircle2 size={13} className="flex-shrink-0 text-[#4F8A67]" aria-hidden="true" />
            ) : task.is_boss_of_day ? (
              <AlertTriangle size={13} className="flex-shrink-0 text-[#D83A2E]" aria-hidden="true" />
            ) : (
              <Circle size={13} className="flex-shrink-0 text-[#B45309]" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate">{task.title}</span>
            <span
              className={`flex-shrink-0 rounded px-1.5 py-0.5 text-[9px] uppercase tracking-wider ${
                task.status === 'completed'
                  ? 'bg-[#4F8A67]/10 text-[#3D6F53]'
                  : task.is_boss_of_day
                    ? 'bg-[#D83A2E]/10 text-[#B92E24]'
                    : 'bg-[#B45309]/10 text-[#8A3D06]'
              }`}
            >
              {task.is_boss_of_day ? 'boss' : task.status}
            </span>
          </button>
        ))}
        {extra > 0 && (
          <span className="rounded bg-ink/5 px-2 py-1 text-[11px] text-mute">
            +{extra} more
          </span>
        )}
      </div>
    </div>
  );
}

function TerminalStatusBadge({ selected }: { selected: SelectedItem }) {
  const { type, data } = selected;
  const activeTaskCount = (data.related_tasks ?? []).filter(task => task.status === 'active').length;
  const label = data.attention_label ?? (
    type === 'pr' && 'is_merged' in data && data.is_merged
      ? 'Merged'
      : data.state === 'closed'
        ? 'Closed'
        : null
  );

  if (!label) return null;

  return (
    <span className="inline-flex items-center rounded bg-[#B45309]/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#8A3D06]">
      {activeTaskCount > 0 ? `${label} · ${activeTaskCount} open task${activeTaskCount === 1 ? '' : 's'}` : label}
    </span>
  );
}

function CommentsSection({ type, id }: { type: ItemType; id: number }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['github-comments', type, id],
    queryFn: () =>
      type === 'pr' ? getGitHubPRComments(id) : getGitHubIssueComments(id),
    staleTime: COMMENTS_STALE_MS,
  });

  return (
    <section>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-mute mb-3">
        Comments
        {data && data.comments.length > 0 && (
          <span className="ml-1.5 text-mute font-normal normal-case tracking-normal">
            {data.comments.length}
          </span>
        )}
      </p>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-24 rounded bg-ink/5 animate-pulse" />
              <div className="h-12 rounded-lg bg-ink/5 animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <p className="text-xs text-mute italic">Could not load comments.</p>
      )}

      {data && data.comments.length === 0 && (
        <p className="text-xs text-mute italic">No comments yet.</p>
      )}

      {data && data.comments.length > 0 && (
        <div className="space-y-3">
          {data.comments.map(comment => (
            <CommentBubble key={comment.id} comment={comment} />
          ))}
        </div>
      )}
    </section>
  );
}

// ─── Detail panel ─────────────────────────────────────────────────────────────

function DetailPanel({
  selected,
  onBack,
}: {
  selected: SelectedItem | null;
  onBack: () => void;
}) {
  if (!selected) {
    return (
      <div className="flex-1 flex items-center justify-center text-mute">
        <div className="text-center space-y-2">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <p className="text-sm">Select an item to see details</p>
        </div>
      </div>
    );
  }

  const { type, data } = selected;
  const number = prNumber(selected);
  const relatedTasks = data.related_tasks ?? [];

  return (
    <div className="flex-1 overflow-y-auto rounded-t-[24px] bg-surface-2 md:rounded-none md:bg-transparent">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-ink/10 bg-surface px-4 py-4 md:px-5">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 rounded px-1 py-1 text-sm font-medium text-[#5B6FA8] transition-colors hover:text-[#334C86] hover:underline md:hidden"
          aria-label="Back to GitHub list"
        >
          <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
          GitHub
        </button>
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <TypeBadge type={type} />
              <span className="text-xs text-mute tabular-nums">#{number}</span>
              <TerminalStatusBadge selected={selected} />
              {data.context_name && (
                <span className="text-xs text-mute bg-ink/5 px-1.5 py-0.5 rounded">
                  {data.context_name}
                </span>
              )}
            </div>
            <h2 className="text-sm font-semibold text-ink leading-snug">{data.title}</h2>
            <p className="text-xs text-mute mt-0.5">{data.repo_name} &middot; @{data.author}</p>
          </div>
          <a
            href={data.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-shrink-0 p-1.5 text-mute hover:text-ink-2 rounded transition-colors"
            title="Open on GitHub"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </a>
        </div>

        {data.labels.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {data.labels.map(label => (
              <span key={label} className="text-[10px] px-1.5 py-0.5 rounded bg-ink/5 text-ink-2">
                {label}
              </span>
            ))}
          </div>
        )}

        <RelatedTasksHeader tasks={relatedTasks} />
      </div>

      <div className="space-y-5 px-4 py-4 md:px-5">
        {/* Needs response — shown prominently when there's a suggestion */}
        {data.has_suggestion && data.ai_suggestion && (
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D83A2E] mb-2">
              New activity — suggested response
            </p>
            <div className="bg-orange-50 rounded-lg px-3 py-3 border border-orange-100">
              <Md>{data.ai_suggestion}</Md>
            </div>
          </section>
        )}

        {/* AI description */}
        {data.ai_description && (
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-mute mb-2">Context</p>
            <Md>{data.ai_description}</Md>
          </section>
        )}

        {!data.ai_description && data.body && (
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-mute mb-2">Description</p>
            <Md>{data.body}</Md>
          </section>
        )}

        {/* Live comments from GitHub */}
        <CommentsSection type={type} id={data.id} />

        {/* Activity timestamps */}
        <section className="text-xs text-mute space-y-0.5 pb-2">
          <p>First seen: {data.first_seen_at ? new Date(data.first_seen_at).toLocaleDateString() : 'unknown'}</p>
          {data.last_activity_at && (
            <p>Last activity: {timeAgo(data.last_activity_at)}</p>
          )}
        </section>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function GitHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [repoFilter, setRepoFilter] = useState<string>('');
  const [syncError, setSyncError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['github-activity'],
    queryFn: getGitHubActivity,
  });

  const stats = data?.stats;
  const prs = data?.prs ?? EMPTY_PRS;
  const issues = data?.issues ?? EMPTY_ISSUES;
  const repoParam = searchParams.get('repo');
  const prParam = searchParams.get('pr');
  const issueParam = searchParams.get('issue');
  const legacyItemParam = searchParams.get('item');

  const syncMutation = useMutation({
    mutationFn: triggerGitHubSync,
    onMutate: () => setSyncError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['github-activity'] });
      await queryClient.invalidateQueries({ queryKey: ['github-comments'] });
    },
    onError: (error) => {
      setSyncError(error instanceof Error ? error.message : 'GitHub sync failed.');
    },
  });

  const selected = useMemo<SelectedItem | null>(() => {
    const parsed = parseSelectionParams(repoParam, prParam, issueParam);
    if (!parsed) return null;

    if (parsed.type === 'pr') {
      const matches = prs.filter(item =>
        item.pr_number === parsed.number &&
        (!parsed.repoName || item.repo_name === parsed.repoName)
      );
      return matches.length === 1 ? { type: 'pr', data: matches[0] } : null;
    }

    const matches = issues.filter(item =>
      item.issue_number === parsed.number &&
      (!parsed.repoName || item.repo_name === parsed.repoName)
    );
    return matches.length === 1 ? { type: 'issue', data: matches[0] } : null;
  }, [repoParam, prParam, issueParam, prs, issues]);

  useEffect(() => {
    const hasSelectionParams = Boolean(repoParam || prParam || issueParam || legacyItemParam);
    if (!hasSelectionParams || isLoading || !data) return;
    if (parseSelectionParams(repoParam, prParam, issueParam) && selected) return;

    const next = new URLSearchParams(searchParams);
    next.delete('repo');
    next.delete('pr');
    next.delete('issue');
    next.delete('item');
    setSearchParams(next, { replace: true });
  }, [data, isLoading, issueParam, legacyItemParam, prParam, repoParam, searchParams, selected, setSearchParams]);

  const allRepos = Array.from(new Set([
    ...prs.map(p => p.repo_name),
    ...issues.map(i => i.repo_name),
  ])).sort();

  const visiblePRs = prs.filter(p => !repoFilter || p.repo_name === repoFilter);
  const visibleIssues = issues.filter(i => !repoFilter || i.repo_name === repoFilter);

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: visiblePRs.length + visibleIssues.length },
    { key: 'prs', label: 'PRs', count: visiblePRs.length },
    { key: 'issues', label: 'Issues', count: visibleIssues.length },
  ];

  function isSelected(type: ItemType, id: number) {
    return selected?.type === type && selected.data.id === id;
  }

  function selectItem(type: ItemType, item: GitHubPRItem | GitHubIssueItem) {
    const number = itemNumber(type, item);
    navigate(`${location.pathname}?repo=${item.repo_name}&${type}=${number}`);
  }

  function clearSelection() {
    const next = new URLSearchParams(searchParams);
    next.delete('repo');
    next.delete('pr');
    next.delete('issue');
    next.delete('item');
    setSearchParams(next, { replace: true });
  }

  const subtitle = stats
    ? `${stats.open_prs} PR${stats.open_prs !== 1 ? 's' : ''} · ${stats.open_issues} issue${stats.open_issues !== 1 ? 's' : ''}`
    : undefined;

  return (
    <PageWrapper title="GitHub" subtitle={subtitle}>
      <div className="flex h-full min-w-0 gap-4 overflow-hidden -mx-4 md:-mx-6 -mt-4 md:-mt-5">

        {/* Left: list */}
        <div className={`${selected ? 'hidden md:flex' : 'flex'} h-full w-full flex-shrink-0 flex-col overflow-hidden border-r border-ink/10 md:w-80`}>

          {/* Stats + sync */}
          <div className="p-3 border-b border-ink/10 space-y-3">
            {isLoading ? (
              <div className="grid grid-cols-2 gap-2">
                {[1, 2].map(i => (
                  <div key={i} className="h-14 rounded-lg bg-ink/5 animate-pulse" />
                ))}
              </div>
            ) : stats && (
              <div className="grid grid-cols-2 gap-2">
                <StatTile label="Repos" value={stats.repos_tracked} />
                <StatTile label="Active tasks" value={stats.active_tasks} />
              </div>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
            >
              {syncMutation.isPending ? 'Syncing...' : 'Sync'}
            </Button>
            {syncError && (
              <p className="text-xs text-[#B42318] leading-snug">{syncError}</p>
            )}
          </div>

          {/* Filters */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-ink/10 gap-2">
            <div className="flex gap-0.5">
              {tabs.map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setFilter(tab.key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    filter === tab.key
                      ? 'bg-ink text-white'
                      : 'text-ink-2 hover:text-ink hover:bg-ink/5'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1 tabular-nums ${filter === tab.key ? 'text-mute' : 'text-mute'}`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
            {allRepos.length > 1 && (
              <select
                value={repoFilter}
                onChange={e => setRepoFilter(e.target.value)}
                className="text-xs text-ink-2 bg-transparent border-none outline-none cursor-pointer max-w-[100px] truncate"
              >
                <option value="">All repos</option>
                {allRepos.map(r => (
                  <option key={r} value={r}>{r.split('/')[1]}</option>
                ))}
              </select>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="space-y-px p-3">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="h-16 rounded bg-ink/5 animate-pulse mb-1" />
                ))}
              </div>
            ) : (
              <>
                {(filter === 'all' || filter === 'prs') && visiblePRs.map(pr => (
                  <ItemRow
                    key={`pr-${pr.id}`}
                    type="pr"
                    item={pr}
                    selected={isSelected('pr', pr.id)}
                    onClick={() => selectItem('pr', pr)}
                  />
                ))}
                {(filter === 'all' || filter === 'issues') && visibleIssues.map(issue => (
                  <ItemRow
                    key={`issue-${issue.id}`}
                    type="issue"
                    item={issue}
                    selected={isSelected('issue', issue.id)}
                    onClick={() => selectItem('issue', issue)}
                  />
                ))}
                {visiblePRs.length === 0 && visibleIssues.length === 0 && (
                  <p className="px-4 py-8 text-sm text-mute text-center">
                    Nothing tracked yet. Add a repo in Settings.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: detail */}
        <div className={`${selected ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col overflow-hidden bg-surface md:bg-transparent`}>
          <DetailPanel selected={selected} onBack={clearSelection} />
        </div>
      </div>
    </PageWrapper>
  );
}
