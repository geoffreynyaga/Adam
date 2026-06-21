import type { JobContext, SubTask, Task, TaskSource, TaskStatus } from '@/types';
import { del, get, patch, post } from './utils';

interface ApiSubTask {
  id: number;
  title: string;
  status: string;
  order: number;
  completed_at?: string | null;
}

// Shape returned by /api/tasks/ — snake_case from Django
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
  completion_signal: string;
  next_action: string;
  snoozed_until: string | null;
  deferred_until: string | null;
  is_high_stakes: boolean;
  stakes_reason: string;
  is_boss_of_day: boolean;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
  project: { id: number; title: string } | null;
  collaborators: { id: string; handle: string }[];
  subtasks?: ApiSubTask[];
  nudge?: string | null;
}

function adaptSubTask(api: ApiSubTask): SubTask {
  return {
    id: String(api.id),
    title: api.title,
    status: api.status as SubTask['status'],
    order: api.order,
    completedAt: api.completed_at ?? undefined,
  };
}

function adaptTask(api: ApiTask): Task {
  return {
    id: String(api.id),
    title: api.title,
    aiDescription: api.ai_description ?? undefined,
    priority: api.priority,
    jobContext: (api.context?.slug ?? '') as JobContext,
    source: api.source as TaskSource,
    deadline: api.deadline ?? undefined,
    tags: [],
    // villainLevel is a transitional shim while components migrate to isBossOfDay
    // (Slice D). The dramatic boss card is now gated by isBossOfDay, not priority.
    villainLevel: api.is_boss_of_day ? 'boss' : 'normal',
    isBossOfDay: api.is_boss_of_day,
    estimatedMinutes: api.estimated_minutes,
    actualMinutes: api.actual_minutes ?? undefined,
    status: api.status as TaskStatus,
    progress: 0,
    createdAt: api.created_at,
    completedAt: api.completed_at ?? undefined,
    completionSignal: api.completion_signal || undefined,
    nextAction: api.next_action || undefined,
    snoozedUntil: api.snoozed_until,
    deferredUntil: api.deferred_until,
    isHighStakes: api.is_high_stakes,
    stakesReason: api.stakes_reason || undefined,
    project: api.project ? { id: String(api.project.id), title: api.project.title } : null,
    collaborators: api.collaborators ?? [],
    subtasks: api.subtasks?.map(adaptSubTask) ?? [],
    nudge: api.nudge ?? null,
  };
}

export async function getTasks(
  status?: 'all' | 'active' | 'completed' | 'snoozed' | 'stale',
): Promise<Task[]> {
  const query = status ? `?status=${status}` : '';
  const data: ApiTask[] = await get(`/api/tasks/${query}`);
  return data.map(adaptTask);
}

export async function getDeferredTasks(): Promise<Task[]> {
  const data: ApiTask[] = await get('/api/tasks/?filter=deferred');
  return data.map(adaptTask);
}

export async function getTask(id: string | number): Promise<Task> {
  const data: ApiTask = await get(`/api/tasks/${id}/`);
  return adaptTask(data);
}

export type ProjectStatus = 'active' | 'completed' | 'expired' | 'archived';

export interface ApiProject {
  id: number;
  title: string;
  slug: string;
  description?: string;
  context: { id: number; name: string; slug: string; color_hex: string } | null;
  status: ProjectStatus;
  start_date?: string | null;
  end_date?: string | null;
  notes_path?: string;
  active_task_count?: number;
  completed_task_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ApiProjectDetail extends ApiProject {
  tasks: ApiTask[];
}

export async function getProjects(): Promise<ApiProject[]> {
  return get('/api/tasks/projects/');
}

export async function getProjectsByStatus(status: ProjectStatus | 'all'): Promise<ApiProject[]> {
  return get(`/api/tasks/projects/?status=${status}`);
}

export async function getProject(id: number | string): Promise<ApiProjectDetail> {
  return get(`/api/tasks/projects/${id}/`);
}

export function getProjectTasks(detail: ApiProjectDetail): Task[] {
  return detail.tasks.map(adaptTask);
}

export interface CreateProjectPayload {
  title: string;
  description?: string;
  context_slug?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

export async function createProject(payload: CreateProjectPayload): Promise<ApiProject> {
  return post('/api/tasks/projects/create/', payload);
}

export interface UpdateProjectPayload {
  title?: string;
  description?: string;
  context_slug?: string | null;
  status?: ProjectStatus;
  start_date?: string | null;
  end_date?: string | null;
}

export async function updateProject(
  id: number | string,
  payload: UpdateProjectPayload,
): Promise<ApiProject> {
  return patch(`/api/tasks/projects/${id}/`, payload);
}

export function closeProject(id: number | string): Promise<ApiProject> {
  return updateProject(id, { status: 'completed' });
}

export function archiveProject(id: number | string): Promise<ApiProject> {
  return updateProject(id, { status: 'archived' });
}

export function reopenProject(id: number | string): Promise<ApiProject> {
  return updateProject(id, { status: 'active' });
}

export interface CreateTaskPayload {
  title: string;
  context_slug: string;
  priority: number;
  project_id?: number | null;
  collaborator_ids?: string[];
  deadline?: string | null;
  estimated_minutes?: number;
}

export async function createTask(payload: CreateTaskPayload): Promise<Task> {
  const data: ApiTask = await post('/api/tasks/create/', payload);
  return adaptTask(data);
}

export interface UpdateTaskPayload {
  title?: string;
  status?: TaskStatus;
  collaborator_ids?: string[];
  project_id?: number | null;
  next_action?: string;
  snoozed_until?: string | null;
  deferred_until?: string | null;
  is_high_stakes?: boolean;
  stakes_reason?: string;
  is_boss_of_day?: boolean;
}

export function promoteToBossOfDay(id: string | number): Promise<Task> {
  return updateTask(id, { is_boss_of_day: true });
}

export function clearBossOfDay(id: string | number): Promise<Task> {
  return updateTask(id, { is_boss_of_day: false });
}

export async function updateTask(id: string | number, payload: UpdateTaskPayload): Promise<Task> {
  const data: ApiTask = await patch(`/api/tasks/${id}/`, payload);
  return adaptTask(data);
}

// Tomorrow 09:00 local time, as ISO. Frictionless "Not today" snooze — no
// counter, no streak break. Effective hidden-until is later of snoozed_until
// and deferred_until on the backend.
export function snoozeUntilTomorrow(id: string | number): Promise<Task> {
  const t = new Date();
  t.setDate(t.getDate() + 1);
  t.setHours(9, 0, 0, 0);
  return updateTask(id, { snoozed_until: t.toISOString() });
}

export function deferUntil(id: string | number, iso: string): Promise<Task> {
  return updateTask(id, { deferred_until: iso });
}

export function bringBackNow(id: string | number): Promise<Task> {
  return updateTask(id, { deferred_until: null });
}

export interface CreateSubTaskPayload {
  title: string;
  order?: number;
}

export async function createSubTask(
  parentId: string | number,
  payload: CreateSubTaskPayload,
): Promise<SubTask> {
  const data: ApiSubTask = await post(`/api/tasks/${parentId}/subtasks/`, payload);
  return adaptSubTask(data);
}

// Promote a subtask to top-level (clear its parent).
export function promoteToTopLevel(id: string | number): Promise<Task> {
  return patch(`/api/tasks/${id}/`, { parent: null }).then((data: ApiTask) => adaptTask(data));
}

// Demote a top-level task to a subtask of another task.
export function demoteUnder(id: string | number, parentId: string | number): Promise<Task> {
  return patch(`/api/tasks/${id}/`, { parent: parentId }).then((data: ApiTask) => adaptTask(data));
}

export function deleteTask(id: string | number): Promise<null> {
  return del(`/api/tasks/${id}/`);
}

// Reorder a subtask. Frontend computes the new order index based on neighbours.
export function setSubtaskOrder(id: string | number, order: number): Promise<Task> {
  return patch(`/api/tasks/${id}/`, { order }).then((data: ApiTask) => adaptTask(data));
}

export interface WeeklyStats {
  tasks_completed: number;
  tasks_overdue: number;
  on_time_rate: number;
  ai_vs_manual: { ai: number; manual: number };
  context_breakdown: { slug: string; name: string; completed: number; active: number }[];
}

export async function getWeeklyStats(): Promise<WeeklyStats> {
  return get('/api/tasks/weekly-stats/');
}
