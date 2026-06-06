import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { AppState, NativeModules, Platform } from 'react-native';

import { GetTasksAPI, type Task } from '@/api/tasks';
import { getFromSecureStore } from '@/api/utils';
import { Colors } from '@/constants/theme';
import { localDateKey } from '@/lib/dateKey';

const ACTIVE_TASKS_QUERY_KEY = ['tasks', 'active'] as const;

interface WidgetBridge {
  writeWidgetData?: (json: string) => void;
}

interface WidgetTask {
  id: string;
  title: string;
  priority: Task['priority'];
  isBoss: boolean;
  colorHex: string;
}

const widgetBridge = NativeModules.VoiceCaptureBridge as WidgetBridge | undefined;

function priorityColor(priority: Task['priority']) {
  if (priority <= 2) return Colors.priorityHigh;
  if (priority === 3) return Colors.priorityMedium;
  return Colors.priorityLow;
}

export function writeTodayTasksWidget(tasks: Task[]) {
  if (Platform.OS !== 'ios' || !widgetBridge?.writeWidgetData) return;

  const today = localDateKey();
  const widgetTasks: WidgetTask[] = tasks
    .filter((task) => task.status === 'active' && task.deadline?.slice(0, 10) === today)
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        Number(b.isBossOfDay) - Number(a.isBossOfDay) ||
        (a.deadline ?? '').localeCompare(b.deadline ?? '')
    )
    .slice(0, 5)
    .map((task) => ({
      id: task.id,
      title: task.title,
      priority: task.priority,
      isBoss: task.isBossOfDay,
      colorHex: priorityColor(task.priority),
    }));

  widgetBridge.writeWidgetData(
    JSON.stringify({
      updatedAt: new Date().toISOString(),
      tasks: widgetTasks,
    })
  );
}

export async function refreshTodayTasksWidget() {
  if (Platform.OS !== 'ios' || !widgetBridge?.writeWidgetData) return;
  const token = await getFromSecureStore('userToken');
  if (!token) {
    writeTodayTasksWidget([]);
    return;
  }

  const tasks = await GetTasksAPI('active');
  writeTodayTasksWidget(tasks);
}

export function TodayTasksWidgetSync() {
  const queryClient = useQueryClient();

  const refresh = useCallback(async () => {
    if (Platform.OS !== 'ios' || !widgetBridge?.writeWidgetData) return;
    const token = await getFromSecureStore('userToken');
    if (!token) {
      writeTodayTasksWidget([]);
      return;
    }

    try {
      const tasks = await queryClient.fetchQuery({
        queryKey: ACTIVE_TASKS_QUERY_KEY,
        queryFn: () => GetTasksAPI('active'),
        staleTime: 0,
      });
      writeTodayTasksWidget(tasks);
    } catch {
      // Widget refresh should never interrupt normal app startup or foregrounding.
    }
  }, [queryClient]);

  useEffect(() => {
    void refresh();

    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (
        event.query.queryKey[0] === ACTIVE_TASKS_QUERY_KEY[0] &&
        event.query.queryKey[1] === ACTIVE_TASKS_QUERY_KEY[1] &&
        Array.isArray(event.query.state.data)
      ) {
        writeTodayTasksWidget(event.query.state.data as Task[]);
      }
    });
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      unsubscribe();
      appStateSubscription.remove();
    };
  }, [queryClient, refresh]);

  return null;
}
