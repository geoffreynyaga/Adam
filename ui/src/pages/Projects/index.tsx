import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import {
  archiveProject,
  closeProject,
  getProject,
  getProjectsByStatus,
  reopenProject,
  updateProject,
  type ApiProject,
  type ApiProjectDetail,
  type ProjectStatus,
} from '@/api/tasks.api';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { Button } from '@/components/ui/Button';

type Tab = 'active' | 'completed' | 'expired' | 'archived' | 'all';

const TABS: { key: Tab; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Done' },
  { key: 'expired', label: 'Expired' },
  { key: 'archived', label: 'Archived' },
  { key: 'all', label: 'All' },
];

export function Projects() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>('active');
  const isDesktop = useIsDesktop();
  const selectedId = searchParams.get('id');

  const queryClient = useQueryClient();

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', 'by-status', tab],
    queryFn: () => getProjectsByStatus(tab),
  });

  const { data: detail, isFetching: detailLoading } = useQuery<ApiProjectDetail | null>({
    queryKey: ['project', selectedId],
    queryFn: () => (selectedId ? getProject(selectedId) : Promise.resolve(null)),
    enabled: !!selectedId,
  });

  // Keep the desktop split view populated; mobile starts on the list.
  useEffect(() => {
    const firstId = projects[0]?.id;
    if (isDesktop && !selectedId && firstId && !isLoading) {
      setSearchParams({ id: String(firstId) }, { replace: true });
    }
  }, [isDesktop, isLoading, projects, selectedId, setSearchParams]);

  function selectProject(id: number | string) {
    setSearchParams({ id: String(id) });
  }

  function clearSelection() {
    setSearchParams({}, { replace: true });
  }

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    if (selectedId) {
      queryClient.invalidateQueries({ queryKey: ['project', selectedId] });
    }
  }

  return (
    <PageWrapper
      title="Projects"
      subtitle={isLoading ? 'Loading...' : `${projects.length} in view`}
      action={
        <div className="flex gap-2">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === key ? 'bg-ink text-white' : 'text-ink-2 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <div className="-mx-4 -mt-4 flex h-full min-w-0 gap-4 overflow-hidden md:-mx-6 md:-mt-5">
        <ProjectList
          projects={projects}
          selectedId={selectedId}
          onSelect={selectProject}
          loading={isLoading}
          className={selectedId ? 'hidden md:flex' : 'flex'}
        />
        <div className={`${selectedId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col overflow-hidden`}>
          <ProjectDetail
            detail={detail ?? null}
            loading={detailLoading}
            onMutated={invalidateAll}
            onBack={clearSelection}
          />
        </div>
      </div>
    </PageWrapper>
  );
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return isDesktop;
}

// ─── List column ──────────────────────────────────────────────────────────────

interface ProjectListProps {
  projects: ApiProject[];
  selectedId: string | null;
  onSelect: (id: number) => void;
  loading: boolean;
  className?: string;
}

function ProjectList({ projects, selectedId, onSelect, loading, className = 'flex' }: ProjectListProps) {
  if (loading) {
    return (
      <div className={`${className} h-full w-full flex-shrink-0 items-center justify-center border-r border-ink/10 text-sm text-mute md:w-80`}>
        Loading projects...
      </div>
    );
  }
  if (projects.length === 0) {
    return (
      <div className={`${className} h-full w-full flex-shrink-0 items-center justify-center border-r border-ink/10 px-4 text-center text-sm italic text-mute md:w-80`}>
        No projects in this view.
      </div>
    );
  }
  return (
    <div className={`${className} h-full w-full flex-shrink-0 flex-col overflow-hidden border-r border-ink/10 md:w-80`}>
      <div className="border-b border-ink/10 px-3 py-2">
        <p className="eyebrow">Projects</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {projects.map((p) => {
          const selected = String(p.id) === selectedId;
          return (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              className={`w-full border-b border-stone-50 px-4 py-3 text-left transition-colors ${
                selected ? 'bg-orange-50' : 'hover:bg-white/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-ink">
                    {p.title}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-mute">
                    {p.context && (
                      <span className="flex min-w-0 items-center gap-1">
                        <span
                          className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
                          style={{ backgroundColor: p.context.color_hex }}
                        />
                        <span className="truncate">{p.context.name}</span>
                      </span>
                    )}
                    {p.context && <span>·</span>}
                    <span>{p.active_task_count ?? 0} open</span>
                    {(p.completed_task_count ?? 0) > 0 && (
                      <>
                        <span>·</span>
                        <span>{p.completed_task_count} done</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <StatusPill status={p.status} />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: ProjectStatus }) {
  const style: Record<ProjectStatus, string> = {
    active: 'bg-ink/5 text-ink-2',
    completed: 'bg-ink/5 text-ink-2',
    expired: 'bg-ink/5 text-ink-2',
    archived: 'bg-ink/10 text-mute',
  };
  const label: Record<ProjectStatus, string> = {
    active: 'active',
    completed: 'done',
    expired: 'expired',
    archived: 'archived',
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style[status]}`}
    >
      {label[status]}
    </span>
  );
}

// ─── Detail column ────────────────────────────────────────────────────────────

interface ProjectDetailProps {
  detail: ApiProjectDetail | null;
  loading: boolean;
  onMutated: () => void;
  onBack: () => void;
}

function ProjectDetail({ detail, loading, onMutated, onBack }: ProjectDetailProps) {
  if (loading && !detail) {
    return (
      <div className="card-frost flex min-h-0 flex-1 items-center justify-center text-sm text-mute">
        Loading project...
      </div>
    );
  }
  if (!detail) {
    return (
      <div
        className="card-frost flex min-h-0 flex-1 items-center justify-center text-sm text-mute italic"
        style={{ fontFamily: 'Fraunces, ui-serif' }}
      >
        Pick a project on the left.
      </div>
    );
  }
  return <ProjectDetailLoaded detail={detail} onMutated={onMutated} onBack={onBack} />;
}

interface LoadedProps {
  detail: ApiProjectDetail;
  onMutated: () => void;
  onBack: () => void;
}

function ProjectDetailLoaded({ detail, onMutated, onBack }: LoadedProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(detail.title);
  const [draftDescription, setDraftDescription] = useState(detail.description ?? '');
  const [draftStart, setDraftStart] = useState(detail.start_date ?? '');
  const [draftEnd, setDraftEnd] = useState(detail.end_date ?? '');

  // Reset draft state when a different project is loaded.
  useEffect(() => {
    setDraftTitle(detail.title);
    setDraftDescription(detail.description ?? '');
    setDraftStart(detail.start_date ?? '');
    setDraftEnd(detail.end_date ?? '');
    setEditing(false);
  }, [detail.id, detail.title, detail.description, detail.start_date, detail.end_date]);

  const save = useMutation({
    mutationFn: () =>
      updateProject(detail.id, {
        title: draftTitle.trim() || detail.title,
        description: draftDescription,
        start_date: draftStart || null,
        end_date: draftEnd || null,
      }),
    onSuccess: () => {
      setEditing(false);
      onMutated();
    },
  });

  const close = useMutation({
    mutationFn: () => closeProject(detail.id),
    onSuccess: onMutated,
  });
  const archive = useMutation({
    mutationFn: () => archiveProject(detail.id),
    onSuccess: onMutated,
  });
  const reopen = useMutation({
    mutationFn: () => reopenProject(detail.id),
    onSuccess: onMutated,
  });

  return (
    <div className="card-frost flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[24px] border-x-0 md:rounded-[18px] md:border-x">
      <header className="flex flex-col gap-3 border-b border-ink/10 bg-white/40 px-4 py-4 md:flex-row md:items-start md:justify-between md:px-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-1.5 rounded px-1 py-1 text-sm font-medium text-[#5B6FA8] transition-colors hover:text-[#334C86] hover:underline md:hidden"
          aria-label="Back to projects list"
        >
          <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
          Projects
        </button>
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full rounded border border-ink/15 bg-white/70 px-2 py-1 text-lg text-ink focus:border-orange-300 focus:outline-none"
              style={{
                fontFamily: 'Fraunces, ui-serif',
                fontVariationSettings: '"opsz" 144, "SOFT" 80',
              }}
            />
          ) : (
            <h2
              className="text-xl leading-tight text-ink md:truncate md:text-2xl"
              style={{
                fontFamily: 'Fraunces, ui-serif',
                fontVariationSettings: '"opsz" 144, "SOFT" 80',
              }}
            >
              {detail.title}
            </h2>
          )}
          <div
            className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-mute"
            style={{ fontFamily: 'Geist, ui-sans-serif' }}
          >
            <StatusPill status={detail.status} />
            {detail.context && (
              <span className="flex items-center gap-1">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: detail.context.color_hex }}
                />
                {detail.context.name}
              </span>
            )}
            <span>·</span>
            <span>created {detail.created_at?.slice(0, 10) ?? '—'}</span>
          </div>
        </div>
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? 'Saving...' : 'Save'}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                Edit
              </Button>
              {(detail.status === 'active' || detail.status === 'expired') && (
                <Button size="sm" onClick={() => close.mutate()} disabled={close.isPending}>
                  Close
                </Button>
              )}
              {(detail.status === 'completed' || detail.status === 'expired') && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => reopen.mutate()}
                  disabled={reopen.isPending}
                >
                  Reopen
                </Button>
              )}
              {detail.status !== 'archived' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => archive.mutate()}
                  disabled={archive.isPending}
                >
                  Archive
                </Button>
              )}
              {detail.status === 'archived' && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => reopen.mutate()}
                  disabled={reopen.isPending}
                >
                  Restore
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-5">
        {/* Dates */}
        <section className="grid gap-4 sm:grid-cols-2">
          <DateField
            label="Start"
            value={editing ? draftStart : (detail.start_date ?? '')}
            editing={editing}
            onChange={setDraftStart}
          />
          <DateField
            label="End"
            value={editing ? draftEnd : (detail.end_date ?? '')}
            editing={editing}
            onChange={setDraftEnd}
          />
        </section>

        {/* Description */}
        <section className="mt-5">
          <p className="eyebrow mb-2">Description</p>
          {editing ? (
            <textarea
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              rows={5}
              className="w-full rounded border border-ink/15 bg-white/70 px-3 py-2 text-sm text-ink focus:border-orange-300 focus:outline-none"
              style={{ fontFamily: 'Geist, ui-sans-serif' }}
              placeholder="What is this project, what's the goal, what's the scope?"
            />
          ) : detail.description ? (
            <p
              className="whitespace-pre-wrap text-sm text-ink-2"
              style={{ fontFamily: 'Geist, ui-sans-serif' }}
            >
              {detail.description}
            </p>
          ) : (
            <p className="text-sm italic text-mute" style={{ fontFamily: 'Fraunces, ui-serif' }}>
              No description yet.
            </p>
          )}
        </section>

        {/* Notes path (read-only) */}
        {detail.notes_path && (
          <section className="mt-5">
            <p className="eyebrow mb-1.5">Notes file</p>
            <code
              className="block truncate rounded bg-ink/5 px-2 py-1 text-[11px] text-ink-2"
              style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
            >
              {detail.notes_path}
            </code>
          </section>
        )}

        {/* Tasks */}
        <section className="mt-6">
          <div className="mb-2 flex items-baseline justify-between">
            <p className="eyebrow">Tasks</p>
            <span className="text-[11px] text-mute" style={{ fontFamily: 'Geist, ui-sans-serif' }}>
              {detail.active_task_count ?? 0} open · {detail.completed_task_count ?? 0} done
            </span>
          </div>
          <TaskList detail={detail} />
        </section>
      </div>
    </div>
  );
}

function DateField({
  label,
  value,
  editing,
  onChange,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="eyebrow mb-1.5">{label}</p>
      {editing ? (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded border border-ink/15 bg-white/70 px-2 py-1.5 text-sm text-ink focus:border-orange-300 focus:outline-none"
          style={{ fontFamily: 'Geist, ui-sans-serif' }}
        />
      ) : (
        <p className="text-sm text-ink-2" style={{ fontFamily: 'Geist, ui-sans-serif' }}>
          {value || '—'}
        </p>
      )}
    </div>
  );
}

function TaskList({ detail }: { detail: ApiProjectDetail }) {
  if (!detail.tasks?.length) {
    return (
      <p className="text-sm italic text-mute" style={{ fontFamily: 'Fraunces, ui-serif' }}>
        No tasks linked yet.
      </p>
    );
  }
  // Group by status: active first, then snoozed/stale, completed last.
  const order: Record<string, number> = { active: 0, stale: 1, snoozed: 2, completed: 3 };
  const sorted = [...detail.tasks].sort(
    (a, b) => (order[a.status] ?? 99) - (order[b.status] ?? 99),
  );
  return (
    <ul className="flex flex-col gap-1.5">
      {sorted.map((t) => (
        <li
          key={t.id}
          className="rounded-md border border-ink/8 bg-white/55 px-3 py-2"
          style={{ fontFamily: 'Geist, ui-sans-serif' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`truncate text-[13.5px] ${
                t.status === 'completed' ? 'text-mute line-through' : 'text-ink'
              }`}
            >
              {t.title}
            </span>
            <span
              className="rounded-full bg-ink/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-mute"
              style={{ fontFamily: 'JetBrains Mono, ui-monospace, monospace' }}
            >
              {t.status}
            </span>
          </div>
          {t.subtasks && t.subtasks.length > 0 && (
            <ul className="mt-1.5 ml-3 flex flex-col gap-0.5 border-l border-ink/10 pl-3">
              {t.subtasks.map((s) => (
                <li
                  key={s.id}
                  className={`text-[12px] ${
                    s.status === 'completed' ? 'text-mute line-through' : 'text-ink-2'
                  }`}
                >
                  {s.title}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
