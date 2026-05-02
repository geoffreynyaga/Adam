import {
  ColumnDef,
  FilterFn,
  SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { JobContextSetting, Task } from '@/types';
import { cn } from '@/lib/utils';
import { daysFromNow, formatDate, formatMinutes } from '@/lib/datetime';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';

import { CountdownTimer } from '@/components/ui/CountdownTimer';

type DeadlineTone = 'overdue' | 'today' | 'tomorrow' | 'normal';
type DeadlineFilterValue = 'all' | DeadlineTone | 'scheduled' | 'none';

interface TaskTableProps {
  tasks: Task[];
  jobContexts: JobContextSetting[];
  contextsLoading?: boolean;
  onTaskClick: (task: Task) => void;
  onVisibleCountChange?: (count: number) => void;
}

const dueFilterOptions: { value: DeadlineFilterValue; label: string }[] = [
  { value: 'all', label: 'All dates' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'tomorrow', label: 'Due tomorrow' },
  { value: 'scheduled', label: 'Later' },
  { value: 'none', label: 'No deadline' },
];

const toneClasses: Record<DeadlineTone, { row: string; title: string; meta: string; badge: string }> = {
  overdue: {
    row: 'bg-red-50/70 hover:bg-red-50',
    title: 'text-stone-900',
    meta: 'text-red-600',
    badge: 'border-red-200 bg-red-100 text-red-700',
  },
  today: {
    row: 'bg-orange-50/80 hover:bg-orange-50',
    title: 'text-stone-900',
    meta: 'text-orange-600',
    badge: 'border-orange-200 bg-orange-100 text-orange-700',
  },
  tomorrow: {
    row: 'bg-sky-50 hover:bg-sky-50',
    title: 'text-stone-900',
    meta: 'text-sky-600',
    badge: 'border-sky-200 bg-sky-100 text-sky-700',
  },
  normal: {
    row: 'bg-stone-50/70 hover:bg-stone-50',
    title: 'text-stone-900',
    meta: 'text-stone-500',
    badge: 'border-stone-200 bg-white text-stone-600',
  },
};

function getDeadlineTone(task: Task): DeadlineTone {
  if (!task.deadline || task.status === 'completed') return 'normal';
  const days = daysFromNow(task.deadline);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return 'normal';
}

function getDeadlineLabel(task: Task): string {
  if (!task.deadline) return 'No deadline';
  const days = daysFromNow(task.deadline);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Tomorrow';
  return formatDate(task.deadline);
}

function getDeadlineSortValue(task: Task): number {
  if (!task.deadline) return Number.MAX_SAFE_INTEGER;
  return new Date(task.deadline).getTime();
}

const deadlineFilterFn: FilterFn<Task> = (row, _columnId, filterValue: DeadlineFilterValue) => {
  if (!filterValue || filterValue === 'all') return true;

  const task = row.original;
  const tone = getDeadlineTone(task);

  if (filterValue === 'none') return !task.deadline;
  if (filterValue === 'scheduled') return !!task.deadline && tone === 'normal';
  return tone === filterValue;
};

const globalTaskFilterFn: FilterFn<Task> = (row, _columnId, filterValue: string) => {
  const query = filterValue.trim().toLowerCase();
  if (!query) return true;

  const task = row.original;
  const haystack = [
    task.title,
    task.project?.title,
    task.jobContext,
    task.status,
    task.aiDescription,
    ...(task.collaborators ?? []).map(c => c.handle),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
};

function ContextBadge({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-600">
      {value.replace(/_/g, ' ')}
    </span>
  );
}

function SortHeader({ label, sorted }: { label: string; sorted: false | 'asc' | 'desc' }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span>{label}</span>
      <span className="inline-flex flex-col justify-center text-stone-300">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className={cn(sorted === 'asc' ? 'text-stone-600' : 'text-stone-300')}>
          <path d="M2 6.5L5 3.5L8 6.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className={cn('-mt-1', sorted === 'desc' ? 'text-stone-600' : 'text-stone-300')}>
          <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
  );
}

function getRowDensityClass(estimatedMinutes?: number) {
  if (estimatedMinutes == null) return 'py-3';
  if (estimatedMinutes <= 29) return 'py-2';
  if (estimatedMinutes <= 60) return 'py-3.5';
  if (estimatedMinutes <= 119) return 'py-5';
  return 'py-5';
}

function FilterRadioGroup<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string; mobileLabel?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white p-1 overflow-x-auto scrollbar-none"
      style={{ scrollbarWidth: 'none' }}
    >
      {options.map(option => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex-shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              active ? 'bg-[#111827] text-white' : 'text-stone-600 hover:bg-stone-100'
            )}
          >
            <span className="md:hidden">{option.mobileLabel ?? option.label}</span>
            <span className="hidden md:inline">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TaskTable({ tasks, jobContexts, contextsLoading = false, onTaskClick, onVisibleCountChange }: TaskTableProps) {
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnFilters, setColumnFilters] = useState<Array<{ id: string; value: unknown }>>([]);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'deadline', desc: false }]);

  const columns = useMemo<ColumnDef<Task>[]>(() => [
    {
      accessorKey: 'title',
      header: ({ column }) => <SortHeader label="Task" sorted={column.getIsSorted()} />,
      cell: ({ row }) => {
        const task = row.original;
        const tone = toneClasses[getDeadlineTone(task)];

        return (
          <div className={cn('min-w-[320px]', getRowDensityClass(task.estimatedMinutes))}>
            <div className="min-w-0 space-y-1.5">
              <p className={cn('font-jakarta text-sm font-semibold leading-snug line-clamp-2', tone.title)}>{task.title}</p>
              {task.project && (
                <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                  <span className="font-mono select-none text-stone-300">└</span>
                  <span className="truncate">{task.project.title}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {task.aiDescription && (
                  <span className="inline-flex items-center px-2 py-1 border rounded-full border-stone-200 bg-stone-100 text-stone-500">
                    AI brief
                  </span>
                )}
                {task.status === 'snoozed' && (
                  <span className="inline-flex items-center px-2 py-1 border rounded-full border-amber-200 bg-amber-50 text-amber-700">
                    Snoozed
                  </span>
                )}
                {task.collaborators && task.collaborators.length > 0 && (
                  <span className="truncate text-stone-400">
                    {(task.collaborators ?? []).map(c => `@${c.handle}`).join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
      sortingFn: (a, b) => a.original.title.localeCompare(b.original.title),
    },
    {
      accessorKey: 'jobContext',
      header: 'Context',
      cell: ({ getValue }) => <ContextBadge value={String(getValue())} />,
      filterFn: 'equalsString',
      enableSorting: false,
    },
    {
      id: 'deadline',
      accessorFn: task => task.deadline ?? '',
      header: ({ column }) => <SortHeader label="Due" sorted={column.getIsSorted()} />,
      cell: ({ row }) => {
        const task = row.original;
        const deadlineTone = getDeadlineTone(task);
        const tone = toneClasses[deadlineTone];
        const deadlineLabel = getDeadlineLabel(task);
        return (
          <div className={cn('space-y-1', getRowDensityClass(task.estimatedMinutes))}>
            {deadlineTone === 'today' && task.deadline ? (
              <CountdownTimer deadline={task.deadline} />
            ) : (
              <p className={cn('text-sm font-medium', tone.meta)}>{deadlineLabel}</p>
            )}
          </div>
        );
      },
      sortingFn: (a, b) => getDeadlineSortValue(a.original) - getDeadlineSortValue(b.original),
      filterFn: deadlineFilterFn,
    },
    {
      accessorKey: 'estimatedMinutes',
      header: ({ column }) => <SortHeader label="Estimate" sorted={column.getIsSorted()} />,
      cell: ({ row, getValue }) => (
        <div className={cn('flex items-center', getRowDensityClass(row.original.estimatedMinutes))}>
          <span className="text-sm text-stone-600">{formatMinutes(Number(getValue()))}</span>
        </div>
      ),
      sortingFn: 'basic',
    },
    {
      accessorKey: 'priority',
      header: ({ column }) => <SortHeader label="Priority" sorted={column.getIsSorted()} />,
      cell: ({ row }) => {
        const task = row.original;
        const priorityBadge: Record<number, string> = {
          1: 'border-red-200 bg-red-100 text-red-700',
          2: 'border-amber-200 bg-amber-100 text-amber-700',
          3: 'border-yellow-200 bg-yellow-50 text-yellow-700',
          4: 'border-sky-200 bg-sky-50 text-sky-700',
          5: 'border-stone-200 bg-white text-stone-500',
        };
        const badgeClass = priorityBadge[Number(task.priority)] ?? 'border-stone-200 bg-white text-stone-500';
        return (
          <div className={cn('flex items-center gap-2', getRowDensityClass(task.estimatedMinutes))}>
            <span className={cn('inline-flex rounded-full border px-2 py-1 text-xs font-semibold', badgeClass)}>
              P{task.priority}
            </span>
            {task.villainLevel === 'boss' && (
              <span className="inline-flex rounded-full border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700">
                Boss
              </span>
            )}
          </div>
        );
      },
      sortingFn: (a, b) => Number(a.original.priority) - Number(b.original.priority),
    },
  ], []);

  const table = useReactTable({
    data: tasks,
    columns,
    state: {
      globalFilter,
      columnFilters,
      sorting,
    },
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onSortingChange: setSorting,
    filterFns: {
      deadlineBucket: deadlineFilterFn,
      globalTask: globalTaskFilterFn,
    },
    globalFilterFn: globalTaskFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;

  useEffect(() => {
    onVisibleCountChange?.(rows.length);
  }, [onVisibleCountChange, rows.length]);

  const visibleColumns = table.getVisibleLeafColumns().length;
  const contextFilterValue = String(table.getColumn('jobContext')?.getFilterValue() ?? 'all');
  const deadlineFilterValue = String(table.getColumn('deadline')?.getFilterValue() ?? 'all') as DeadlineFilterValue;

  return (
    <div className="overflow-hidden rounded-[22px] border border-stone-200 bg-white shadow-sm">
      <div className="border-b border-stone-200 bg-stone-50/80 px-4 py-4 md:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-stone-900" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
              Mission Board
            </p>
            <p className="mt-1 text-xs text-stone-500 hidden md:block">
              Filter directly in the board and open any row for the full editor.
            </p>
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <input
              type="search"
              value={globalFilter}
              onChange={e => setGlobalFilter(e.target.value)}
              placeholder="Search tasks"
              className="min-h-[40px] flex-1 rounded-xl border border-stone-200 bg-white px-3 text-[13px] text-stone-800 placeholder:text-stone-400 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-200"
            />
            <select
              value={contextFilterValue}
              onChange={e => table.getColumn('jobContext')?.setFilterValue(e.target.value === 'all' ? undefined : e.target.value)}
              className="min-h-[40px] w-[118px] rounded-xl border border-stone-200 bg-white px-3 text-[13px] font-medium text-stone-700 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              <option value="all">All</option>
              {jobContexts.map(context => (
                <option key={context.slug} value={context.slug}>
                  {context.name}
                </option>
              ))}
            </select>
          </div>
          <div className="hidden flex-col gap-2.5 md:flex md:flex-row md:flex-wrap md:items-center">
            <input
              type="search"
              value={globalFilter}
              onChange={e => setGlobalFilter(e.target.value)}
              placeholder="Search tasks, @people, or /projects"
              className="min-h-[40px] w-full rounded-xl border border-stone-200 bg-white px-3 text-[13px] text-stone-800 placeholder:text-stone-400 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-200 md:w-[320px] md:text-sm"
            />
            {contextsLoading ? (
              <div className="h-11 w-full animate-pulse rounded-xl bg-stone-100 md:w-[280px]" />
            ) : (
              <FilterRadioGroup
                value={contextFilterValue}
                options={[
                  { value: 'all', label: 'All contexts', mobileLabel: 'All' },
                  ...jobContexts.map(context => ({ value: context.slug, label: context.name })),
                ]}
                onChange={value => table.getColumn('jobContext')?.setFilterValue(value === 'all' ? undefined : value)}
              />
            )}
            <select
              value={deadlineFilterValue}
              onChange={e => table.getColumn('deadline')?.setFilterValue(e.target.value === 'all' ? undefined : e.target.value)}
              className="hidden min-h-[40px] rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-700 focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-orange-200 md:block"
            >
              {dueFilterOptions.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="divide-y divide-stone-100 md:hidden">
        {rows.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-stone-700">No tasks match these filters.</p>
            <p className="mt-1 text-xs text-stone-400">Try another context or clear the search.</p>
          </div>
        ) : (
          rows.map(row => {
            const task = row.original;
            const toneKey = getDeadlineTone(task);
            const tone = toneClasses[toneKey];
            const deadlineLabel = getDeadlineLabel(task);
            const contextName = jobContexts.find(context => context.slug === task.jobContext)?.name ?? task.jobContext;

            return (
              <button
                key={row.id}
                type="button"
                onClick={() => onTaskClick(task)}
                className={cn('block w-full appearance-none border-0 bg-transparent px-4 py-3.5 text-left outline-none transition-colors active:bg-stone-50', tone.row)}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={cn('font-jakarta text-sm font-semibold leading-snug', tone.title)}>{task.title}</p>
                    </div>
                    <span className={cn('inline-flex shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold', tone.badge)}>
                      {toneKey === 'overdue' ? 'Stale' : deadlineLabel}
                    </span>
                  </div>

                  {(task.project || (task.collaborators?.length ?? 0) > 0) && (
                    <div className="flex items-center justify-between gap-3 text-[11px] text-stone-400">
                      <p className="min-w-0 truncate">{task.project?.title ?? ''}</p>
                      {(task.collaborators?.length ?? 0) > 0 && (
                        <p className="max-w-[42%] truncate text-right">
                          {(task.collaborators ?? []).map(c => `@${c.handle}`).join(', ')}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                    <ContextBadge value={contextName} />
                    <span>{formatMinutes(task.estimatedMinutes)}</span>
                    <span className="inline-flex rounded-full border border-stone-200 bg-white px-2 py-1 font-semibold text-stone-600">
                      P{task.priority}
                    </span>
                    {task.status === 'snoozed' && (
                      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-1 font-semibold text-amber-700">
                        Snoozed
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-[940px] w-full border-separate border-spacing-0">
          <thead>
            {table.getHeaderGroups().map(headerGroup => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map(header => (
                  <th
                    key={header.id}
                    className="border-b border-stone-200 bg-white px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.18em] text-stone-400"
                  >
                    {header.isPlaceholder ? null : (
                      header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 transition-colors hover:text-stone-600"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </button>
                      ) : (
                        <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                      )
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>

          <motion.tbody>
            <AnimatePresence>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={visibleColumns} className="px-6 py-10 text-center">
                    <p className="text-sm font-medium text-stone-700">No tasks match these filters.</p>
                    <p className="mt-1 text-xs text-stone-400">Try loosening the context or date filter.</p>
                  </td>
                </tr>
              )}

              {rows.map((row, index) => {
                const tone = toneClasses[getDeadlineTone(row.original)];
                const cellPaddingClass = getRowDensityClass(row.original.estimatedMinutes);

                return (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ x: 4, transition: { duration: 0.15, ease: 'easeOut' } }}
                    transition={{ duration: 0.18, delay: index * 0.03, ease: 'easeOut' }}
                    onClick={() => onTaskClick(row.original)}
                    className={cn('cursor-pointer transition-colors', tone.row)}
                  >
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className={cn('border-b border-stone-200 last:border-b-0 px-4 align-middle', cellPaddingClass)}>
                        <div>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      </td>
                    ))}
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </motion.tbody>
        </table>
      </div>
    </div>
  );
}
