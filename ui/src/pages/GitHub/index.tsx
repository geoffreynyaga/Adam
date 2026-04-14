import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  getGitHubActivity,
  getGitHubPRComments,
  getGitHubIssueComments,
  type GitHubComment,
  type GitHubPRItem,
  type GitHubIssueItem,
} from '@/api/integrations.api';
import { PageWrapper } from '@/components/layout/PageWrapper';

const COMMENTS_STALE_MS = 2 * 60 * 1000; // 2 min in-memory cache — free re-click speed

// ─── Types ────────────────────────────────────────────────────────────────────

type ItemType = 'pr' | 'issue';
type FilterTab = 'all' | 'prs' | 'issues';

interface SelectedItem {
  type: ItemType;
  data: GitHubPRItem | GitHubIssueItem;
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

// ─── Stat tile ────────────────────────────────────────────────────────────────

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 bg-white rounded-lg border border-stone-100">
      <span className="text-xl font-bold text-stone-900 tabular-nums">{value}</span>
      <span className="text-xs text-stone-400">{label}</span>
    </div>
  );
}

// ─── Type badge ───────────────────────────────────────────────────────────────

function TypeBadge({ type }: { type: ItemType }) {
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
      type === 'pr'
        ? 'bg-stone-100 text-stone-500'
        : 'bg-stone-100 text-stone-500'
    }`}>
      {type === 'pr' ? 'PR' : 'Issue'}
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

  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-4 py-3 border-b border-stone-50 transition-colors ${
        selected ? 'bg-orange-50' : 'hover:bg-stone-50'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <TypeBadge type={type} />
            <span className="text-xs text-stone-400 tabular-nums">#{number}</span>
            {item.has_suggestion && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] flex-shrink-0" title="New activity needs response" />
            )}
          </div>
          <p className="text-sm text-stone-800 font-medium leading-snug line-clamp-2">{item.title}</p>
          <p className="text-xs text-stone-400 mt-1 truncate">{item.repo_name}</p>
        </div>
        <div className="flex-shrink-0 text-right">
          <p className="text-xs text-stone-400">{timeAgo(item.last_activity_at)}</p>
          {item.context_name && (
            <p className="text-[10px] text-stone-400 mt-1">{item.context_name}</p>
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
    <div className={proseClasses} style={{ fontFamily: 'Fraunces, serif' }}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}

function CommentBubble({ comment }: { comment: GitHubComment }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-stone-700" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          @{comment.author}
        </span>
        {comment.created_at && (
          <span className="text-[10px] text-stone-400">{timeAgo(comment.created_at)}</span>
        )}
      </div>
      <div className="bg-stone-50 rounded-lg px-3 py-2.5 border border-stone-100">
        <Md>{comment.body}</Md>
      </div>
    </div>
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
      <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-3">
        Comments
        {data && data.comments.length > 0 && (
          <span className="ml-1.5 text-stone-300 font-normal normal-case tracking-normal">
            {data.comments.length}
          </span>
        )}
      </p>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-24 rounded bg-stone-100 animate-pulse" />
              <div className="h-12 rounded-lg bg-stone-100 animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <p className="text-xs text-stone-400 italic">Could not load comments.</p>
      )}

      {data && data.comments.length === 0 && (
        <p className="text-xs text-stone-400 italic">No comments yet.</p>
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

function DetailPanel({ selected }: { selected: SelectedItem | null }) {
  if (!selected) {
    return (
      <div className="flex-1 flex items-center justify-center text-stone-300">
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

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="px-5 py-4 border-b border-stone-100 sticky top-0 bg-white z-10">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <TypeBadge type={type} />
              <span className="text-xs text-stone-400 tabular-nums">#{number}</span>
              {data.context_name && (
                <span className="text-xs text-stone-400 bg-stone-100 px-1.5 py-0.5 rounded">
                  {data.context_name}
                </span>
              )}
            </div>
            <h2 className="text-sm font-semibold text-stone-900 leading-snug">{data.title}</h2>
            <p className="text-xs text-stone-400 mt-0.5">{data.repo_name} &middot; @{data.author}</p>
          </div>
          <a
            href={data.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-shrink-0 p-1.5 text-stone-400 hover:text-stone-700 rounded transition-colors"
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
              <span key={label} className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-500">
                {label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="px-5 py-4 space-y-5">
        {/* Needs response — shown prominently when there's a suggestion */}
        {data.has_suggestion && data.ai_suggestion && (
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#EA580C] mb-2">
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
            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-2">Context</p>
            <Md>{data.ai_description}</Md>
          </section>
        )}

        {/* Linked project + tasks */}
        {data.project_title && (
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-2">Project</p>
            <p className="text-xs font-medium text-stone-700 mb-2">{data.project_title}</p>
            {data.active_tasks.length > 0 && (
              <ul className="space-y-1.5">
                {data.active_tasks.map(task => (
                  <li key={task.id} className="flex items-start gap-2">
                    <span className="mt-0.5 w-1 h-1 rounded-full bg-stone-300 flex-shrink-0" />
                    <span className="text-xs text-stone-600">{task.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Live comments from GitHub */}
        <CommentsSection type={type} id={data.id} />

        {/* Activity timestamps */}
        <section className="text-xs text-stone-400 space-y-0.5 pb-2">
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
  const [filter, setFilter] = useState<FilterTab>('all');
  const [repoFilter, setRepoFilter] = useState<string>('');
  const [selected, setSelected] = useState<SelectedItem | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['github-activity'],
    queryFn: getGitHubActivity,
  });

  const stats = data?.stats;
  const prs = data?.prs ?? [];
  const issues = data?.issues ?? [];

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

  const subtitle = stats
    ? `${stats.open_prs} PR${stats.open_prs !== 1 ? 's' : ''} · ${stats.open_issues} issue${stats.open_issues !== 1 ? 's' : ''}`
    : undefined;

  return (
    <PageWrapper title="GitHub" subtitle={subtitle}>
      <div className="flex gap-4 h-full -mx-4 md:-mx-6 -mt-4 md:-mt-5">

        {/* Left: list */}
        <div className="flex flex-col w-80 flex-shrink-0 border-r border-stone-100 h-full overflow-hidden">

          {/* Stats */}
          {isLoading ? (
            <div className="grid grid-cols-2 gap-2 p-3 border-b border-stone-100">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-14 rounded-lg bg-stone-100 animate-pulse" />
              ))}
            </div>
          ) : stats && (
            <div className="grid grid-cols-2 gap-2 p-3 border-b border-stone-100">
              <StatTile label="Open PRs" value={stats.open_prs} />
              <StatTile label="Open Issues" value={stats.open_issues} />
              <StatTile label="Repos" value={stats.repos_tracked} />
              <StatTile label="Active tasks" value={stats.active_tasks} />
            </div>
          )}

          {/* Filters */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-stone-100 gap-2">
            <div className="flex gap-0.5">
              {tabs.map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setFilter(tab.key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    filter === tab.key
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-500 hover:text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1 tabular-nums ${filter === tab.key ? 'text-stone-300' : 'text-stone-400'}`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
            {allRepos.length > 1 && (
              <select
                value={repoFilter}
                onChange={e => setRepoFilter(e.target.value)}
                className="text-xs text-stone-500 bg-transparent border-none outline-none cursor-pointer max-w-[100px] truncate"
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
                  <div key={i} className="h-16 rounded bg-stone-100 animate-pulse mb-1" />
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
                    onClick={() => setSelected({ type: 'pr', data: pr })}
                  />
                ))}
                {(filter === 'all' || filter === 'issues') && visibleIssues.map(issue => (
                  <ItemRow
                    key={`issue-${issue.id}`}
                    type="issue"
                    item={issue}
                    selected={isSelected('issue', issue.id)}
                    onClick={() => setSelected({ type: 'issue', data: issue })}
                  />
                ))}
                {visiblePRs.length === 0 && visibleIssues.length === 0 && (
                  <p className="px-4 py-8 text-sm text-stone-400 text-center">
                    Nothing tracked yet. Add a repo in Settings.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: detail */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <DetailPanel selected={selected} />
        </div>
      </div>
    </PageWrapper>
  );
}
