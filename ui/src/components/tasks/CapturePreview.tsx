/**
 * CapturePreview — shown after Adam processes a capture note.
 *
 * Left: rendered task card preview
 * Right: editable fields (title, priority, deadline, estimated time, project)
 * Bottom: warnings for unresolved @handles or /slugs
 *
 * Confirm → POST /api/capture/confirm/
 * Discard → POST /api/capture/discard/
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';

import { CapturePreviewItem, confirmCapture, discardCapture } from '@/api/capture.api';
import { getJobContexts } from '@/api/contexts.api';
import { SubtaskTree } from '@/components/tasks/SubtaskTree';
import { Markdown } from '@/components/ui/Markdown';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { applyWikilinks } from '@/components/WikiLink';
import { Priority, getShirtSize, getThemeTier } from '@/lib/taskThemes';
import { cn } from '@/lib/utils';
import type { JobContext, JobContextSetting } from '@/types';

// ─── Priority labels ───────────────────────────────────────────────────────────

const PRIORITY_META: Record<number, { color: string }> = {
  1: { color: '#DC2626' },
  2: { color: '#DC2626' },
  3: { color: '#D97706' },
  4: { color: '#6B7280' },
  5: { color: '#6B7280' },
};

// ─── Single preview card ───────────────────────────────────────────────────────

interface CapturePreviewCardProps {
  item: CapturePreviewItem;
  raw: string;
  job_context: JobContext;
  onDismiss: () => void;
}

function CapturePreviewCard({ item, raw, job_context, onDismiss }: CapturePreviewCardProps) {
  const queryClient = useQueryClient();
  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });
  const ctxMeta = (jobContexts as JobContextSetting[]).find((c) => c.slug === job_context);
  const ctxLabel = ctxMeta?.name ?? job_context;

  // Editable fields — pre-populated from Adam's output
  const [title, setTitle] = useState(item.task.title);
  const [priority, setPriority] = useState<1 | 2 | 3 | 4 | 5>(item.task.priority);
  const [deadline, setDeadline] = useState(item.task.deadline ?? '');
  const [estMinutes, setEstMinutes] = useState(String(item.task.estimated_minutes ?? 30));
  const [isHighStakes, setIsHighStakes] = useState(!!item.task.is_high_stakes);
  const [stakesReason, setStakesReason] = useState(item.task.stakes_reason ?? '');

  const confirmMutation = useMutation({
    mutationFn: () =>
      confirmCapture({
        task: {
          ...item.task,
          title,
          priority,
          deadline: deadline || null,
          estimated_minutes: parseInt(estMinutes) || 30,
          is_high_stakes: isHighStakes,
          stakes_reason: isHighStakes ? stakesReason.trim() : '',
        },
        claude_output: item.claude_output,
        raw,
        job_context,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onDismiss();
    },
  });

  const discardMutation = useMutation({
    mutationFn: () => discardCapture({ raw, job_context, claude_output: item.claude_output }),
    onSuccess: onDismiss,
  });

  const meta = PRIORITY_META[priority] ?? PRIORITY_META[3];
  const tier = getThemeTier(priority as Priority);
  const TierIcon = tier.Icon;
  const estMinutesNum = parseInt(estMinutes) || 0;
  const shirt = getShirtSize(estMinutesNum);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18 }}
      className="bg-surface border border-stone-200 rounded-lg shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 bg-stone-50">
        <span
          className="text-[11px] font-bold uppercase tracking-widest text-stone-400"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
        >
          AI Preview
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
            style={{ background: `${meta.color}18`, color: meta.color }}
          >
            <TierIcon size={11} aria-hidden="true" />
            {tier.shortLabel}
            {shirt && <span className="opacity-70">· {shirt}</span>}
          </span>
          <span className="text-[10px] text-stone-400">{ctxLabel}</span>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {/* Unresolved warnings */}
        {(item.warnings.unresolved_handles.length > 0 || item.warnings.unresolved_project) && (
          <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 space-y-0.5">
            {item.warnings.unresolved_handles.length > 0 && (
              <p>
                Unresolved people: {item.warnings.unresolved_handles.join(', ')} — assign manually
                after saving
              </p>
            )}
            {item.warnings.unresolved_project && (
              <p>
                Project <span className="font-mono">/{item.warnings.unresolved_project}</span> not
                found — task will be saved without a project
              </p>
            )}
          </div>
        )}

        {/* Title */}
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border border-stone-200 rounded-md px-3 py-1.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-300 transition-colors"
          />
        </div>

        {item.task.new_project && (
          <div className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-orange-500">
              New project
            </p>
            <p className="mt-0.5 text-sm font-semibold text-stone-800">
              {item.task.new_project.title}
            </p>
            {item.task.new_project.description && (
              <p className="mt-0.5 text-xs text-stone-600">{item.task.new_project.description}</p>
            )}
          </div>
        )}

        {!!item.task.subtasks?.length && (
          <div aria-label={`${item.task.subtasks.length} proposed subtasks`}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-xs font-medium text-ink-2">Proposed flow</span>
              <div className="h-px flex-1 bg-ink/10" aria-hidden="true" />
              <span className="font-mono text-[10.5px] tracking-[0.04em] text-ink-2/75">
                0/{item.task.subtasks.length}
              </span>
            </div>
            <SubtaskTree
              items={item.task.subtasks.map((subtask, index) => ({
                id: `preview-${index}`,
                title: subtask.title,
                status: 'active',
              }))}
            />
          </div>
        )}

        <div className="flex gap-3">
          {/* Priority */}
          <div className="flex-1">
            <label className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
              Priority
            </label>
            <div className="flex gap-1">
              {([1, 2, 3, 4, 5] as const).map((p) => {
                const m = PRIORITY_META[p];
                const PIcon = getThemeTier(p as Priority).Icon;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    title={getThemeTier(p as Priority).label}
                    className={cn(
                      'flex-1 py-1.5 rounded border text-xs font-semibold transition-colors flex items-center justify-center',
                      priority === p
                        ? 'border-transparent text-white'
                        : 'bg-surface border-stone-200 text-stone-400',
                    )}
                    style={priority === p ? { backgroundColor: m.color } : {}}
                  >
                    <PIcon size={14} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Estimated */}
          <div className="w-24">
            <label className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
              Est. min
            </label>
            <input
              type="number"
              min="0"
              value={estMinutes}
              onChange={(e) => setEstMinutes(e.target.value)}
              className="w-full border border-stone-200 rounded-md px-2 py-1.5 text-sm text-stone-900 text-center focus:outline-none focus:ring-2 focus:ring-orange-200 transition-colors"
            />
          </div>
        </div>

        {/* Deadline */}
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1">
            Deadline
          </label>
          <input
            type="datetime-local"
            value={deadline ? deadline.slice(0, 16) : ''}
            onChange={(e) => setDeadline(e.target.value ? `${e.target.value}:00` : '')}
            className="w-full border border-stone-200 rounded-md px-3 py-1.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-orange-200 transition-colors"
          />
        </div>

        {/* High-stakes toggle */}
        <div>
          <label
            className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            High-stakes
          </label>
          <SwitchRow
            title={isHighStakes ? 'Flagged' : 'High-stakes'}
            description={
              isHighStakes ? 'Real downside if this slips.' : 'Flag if slipping has real downside.'
            }
            checked={isHighStakes}
            onCheckedChange={setIsHighStakes}
            accent="rose"
            className="rounded-md px-3 py-2"
          >
            {isHighStakes && (
              <input
                type="text"
                value={stakesReason}
                onChange={(e) => setStakesReason(e.target.value)}
                maxLength={200}
                placeholder="What breaks if this slips?"
                className="w-full rounded-md border border-rose-200 bg-surface px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-300 transition-colors"
                style={{ fontFamily: 'Inter, ui-sans-serif' }}
              />
            )}
          </SwitchRow>
        </div>

        {/* AI description — read-only, shown only when present */}
        {item.task.ai_description && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-1.5">
              AI notes
            </label>
            <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-600">
              <Markdown
                enableWikiLinks
                className="prose prose-xs max-w-none prose-p:my-0.5 prose-li:my-0 prose-headings:text-stone-700 prose-headings:text-xs prose-code:text-[11px] [&_a[href^='#wiki:']]:font-medium [&_a[href^='#wiki:']]:text-orange-600 hover:[&_a[href^='#wiki:']]:text-orange-800 hover:[&_a[href^='#wiki:']]:underline"
              >
                {applyWikilinks(item.task.ai_description)}
              </Markdown>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => discardMutation.mutate()}
            disabled={discardMutation.isPending}
            className="px-3 py-1.5 text-xs text-stone-400 hover:text-stone-700 transition-colors"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={() => confirmMutation.mutate()}
            disabled={
              confirmMutation.isPending || !title.trim() || (isHighStakes && !stakesReason.trim())
            }
            className="px-4 py-1.5 bg-[#D83A2E] hover:bg-orange-700 text-white text-xs font-bold rounded-md transition-colors disabled:opacity-50"
          >
            {confirmMutation.isPending
              ? 'Saving…'
              : item.task.new_project || item.task.subtasks?.length
                ? 'Confirm all'
                : 'Confirm'}
          </button>
        </div>

        {confirmMutation.isError && (
          <p className="text-xs text-red-500">Save failed — check the fields and try again.</p>
        )}
      </div>
    </motion.div>
  );
}

// ─── Container — renders all previews for a single capture ────────────────────

interface CapturePreviewListProps {
  previews: CapturePreviewItem[];
  raw: string;
  job_context: JobContext;
  onAllDismissed: () => void;
  onPreviewDismissed?: (remainingPreviews: CapturePreviewItem[]) => void;
}

export function CapturePreviewList({
  previews: initialPreviews,
  raw,
  job_context,
  onAllDismissed,
  onPreviewDismissed,
}: CapturePreviewListProps) {
  // Own a local copy so index shifts from parent state updates don't corrupt dismissal tracking
  const [previews, setPreviews] = useState(initialPreviews);

  function dismiss(index: number) {
    const remaining = previews.filter((_, i) => i !== index);
    setPreviews(remaining);
    if (remaining.length === 0) {
      onAllDismissed();
    } else {
      onPreviewDismissed?.(remaining);
    }
  }

  return (
    <AnimatePresence>
      {previews.map((item, i) => (
        <CapturePreviewCard
          key={`${item.task.title}-${i}`}
          item={item}
          raw={raw}
          job_context={job_context}
          onDismiss={() => dismiss(i)}
        />
      ))}
    </AnimatePresence>
  );
}
