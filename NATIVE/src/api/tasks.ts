import { get, post, patch } from './utils';

interface ApiTask {
  id: number;
  title: string;
  ai_description: string | null;
  priority: 1 | 2 | 3 | 4 | 5;
  status: string;
  source: string;
  deadline: string | null;
  estimated_minutes: number;
  actual_minutes: number | null;
  created_at: string;
  completed_at: string | null;
  next_action: string;
  snoozed_until: string | null;
  deferred_until: string | null;
  is_boss_of_day: boolean;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
  project: { id: number; title: string } | null;
  collaborators: { id: number; handle: string }[];
  nudge?: string | null;
}

export interface Task {
  id: string;
  title: string;
  aiDescription?: string;
  priority: 1 | 2 | 3 | 4 | 5;
  jobContext: string;
  contextColorHex: string;
  source: string;
  deadline?: string;
  villainLevel: 'boss' | 'normal';
  isBossOfDay: boolean;
  estimatedMinutes: number;
  actualMinutes?: number;
  status: string;
  createdAt: string;
  completedAt?: string;
  nextAction?: string;
  snoozedUntil?: string | null;
  deferredUntil?: string | null;
  project: { id: string; title: string } | null;
  collaborators: { id: number; handle: string }[];
  nudge?: string | null;
}

function adaptTask(raw: ApiTask): Task {
  return {
    id: String(raw.id),
    title: raw.title,
    aiDescription: raw.ai_description ?? undefined,
    priority: raw.priority,
    jobContext: raw.context?.slug ?? '',
    contextColorHex: raw.context?.color_hex ?? '#9CA3AF',
    source: raw.source,
    deadline: raw.deadline ?? undefined,
    // Transitional shim: villainLevel now mirrors isBossOfDay so Native components
    // that still read it keep working until they migrate to the boolean directly.
    villainLevel: raw.is_boss_of_day ? 'boss' : 'normal',
    isBossOfDay: raw.is_boss_of_day,
    estimatedMinutes: raw.estimated_minutes,
    actualMinutes: raw.actual_minutes ?? undefined,
    status: raw.status,
    createdAt: raw.created_at,
    completedAt: raw.completed_at ?? undefined,
    nextAction: raw.next_action || undefined,
    snoozedUntil: raw.snoozed_until,
    deferredUntil: raw.deferred_until,
    project: raw.project ? { id: String(raw.project.id), title: raw.project.title } : null,
    collaborators: raw.collaborators ?? [],
    nudge: raw.nudge ?? null,
  };
}

export interface ApiProject {
  id: number;
  title: string;
  slug: string;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
}

export interface CreateTaskPayload {
  title: string;
  context_slug: string;
  priority: number;
  project_id?: number | null;
  collaborator_ids?: number[];
  deadline?: string | null;
  estimated_minutes?: number;
}

export interface UpdateTaskPayload {
  title?: string;
  status?: string;
  collaborator_ids?: number[];
  next_action?: string;
  snoozed_until?: string | null;
  deferred_until?: string | null;
}

export const GetTasksAPI = async (
  status?: 'all' | 'active' | 'completed' | 'snoozed' | 'stale'
): Promise<Task[]> => {
  const qs = status ? `?status=${status}` : '';
  const data = await get<ApiTask[]>(`/api/tasks/${qs}`);
  return data.map(adaptTask);
};

export const GetProjectsAPI = () => get<ApiProject[]>(`/api/tasks/projects/`);

export const CreateTaskAPI = async (payload: CreateTaskPayload): Promise<Task> => {
  const data = await post<ApiTask>(`/api/tasks/create/`, payload);
  return adaptTask(data);
};

export const UpdateTaskAPI = async (
  id: string | number,
  payload: UpdateTaskPayload
): Promise<Task> => {
  const data = await patch<ApiTask>(`/api/tasks/${id}/`, payload);
  return adaptTask(data);
};

// Tomorrow 09:00 local time. Frictionless snooze, no counter.
export const SnoozeUntilTomorrowAPI = (id: string | number): Promise<Task> => {
  const t = new Date();
  t.setDate(t.getDate() + 1);
  t.setHours(9, 0, 0, 0);
  return UpdateTaskAPI(id, { snoozed_until: t.toISOString() });
};

export const DeferUntilAPI = (id: string | number, iso: string): Promise<Task> =>
  UpdateTaskAPI(id, { deferred_until: iso });

export const BringBackNowAPI = (id: string | number): Promise<Task> =>
  UpdateTaskAPI(id, { deferred_until: null });

export const GetDeferredTasksAPI = async (): Promise<Task[]> => {
  const data = await get<ApiTask[]>('/api/tasks/?filter=deferred');
  return data.map(adaptTask);
};

export const GetWeeklyStatsAPI = () =>
  get<{
    tasks_completed: number;
    tasks_overdue: number;
    on_time_rate: number;
    context_breakdown: { slug: string; name: string; completed: number; active: number }[];
  }>(`/api/tasks/weekly-stats/`);
