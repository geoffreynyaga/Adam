import { get } from './utils';
import type { JobContext, Task, TaskSource, TaskStatus } from '@/types';

// Shape returned by /api/tasks/ — snake_case from Django
interface ApiTask {
  id: number;
  title: string;
  priority: 1 | 2 | 3 | 4 | 5;
  job_context: string;
  source: string;
  villain_level: 'minion' | 'elite' | 'boss';
  deadline: string | null;
  estimated_minutes: number;
  actual_minutes: number | null;
  status: string;
  created_at: string;
  completed_at: string | null;
  project: { id: number; title: string } | null;
}

function adaptTask(api: ApiTask): Task {
  return {
    id: String(api.id),
    title: api.title,
    priority: api.priority,
    jobContext: api.job_context as JobContext,
    source: api.source as TaskSource,
    deadline: api.deadline ?? undefined,
    tags: [],
    // Backend has minion/elite/boss; frontend VillainCard only distinguishes boss vs normal
    villainLevel: api.villain_level === 'boss' ? 'boss' : 'normal',
    estimatedMinutes: api.estimated_minutes,
    actualMinutes: api.actual_minutes ?? undefined,
    status: api.status as TaskStatus,
    progress: 0,
    createdAt: api.created_at,
    completedAt: api.completed_at ?? undefined,
    project: api.project ? { id: String(api.project.id), title: api.project.title } : null,
  };
}

export async function getTasks(status?: 'all' | 'active' | 'completed' | 'snoozed' | 'stale'): Promise<Task[]> {
  const query = status ? `?status=${status}` : '';
  const data: ApiTask[] = await get(`/api/tasks/${query}`);
  return data.map(adaptTask);
}
