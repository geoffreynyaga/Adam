/**
 * Finance-specific capture surface.
 *
 * Uses the same TipTap mention package as task capture so @people and
 * /envelopes are real inline tokens instead of plain textarea text.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Envelope, financeApi } from '@/api/finance.api';
import { JobContext, JobContextSetting } from '@/types';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ContextPill } from '@/components/capture/ContextPill';
import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';
import { normalizeFinanceCapturePaste } from './financeCaptureText';
import { slugify } from '@/pages/Finance/settings/_shared';
import { useQuery } from '@tanstack/react-query';
import {
  buildContextColorMap,
  buildMentionOptions,
  type CommandOption,
  type MentionOption,
} from '@/components/capture/captureHelpers';

import { EditorContent, useEditor } from '@tiptap/react';
import Mention from '@tiptap/extension-mention';
import Placeholder from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';

// ─── Payload ──────────────────────────────────────────────────────────────────

export interface FinanceCapturePayload {
  raw: string;
  meta: {
    contextHint?: JobContext;
    mentions: string[];
  };
}

const ENVELOPE_COLOR = '#D83A2E';

function envelopeToCommand(e: Envelope): CommandOption {
  return { slug: slugify(e.name), label: e.name, color: ENVELOPE_COLOR, contextSlug: e.context_slug ?? null };
}

interface AutoSource { type: 'envelope' | 'person'; label: string; jobContext: JobContext }

type SuggestionState =
  | {
      type: 'mention';
      items: MentionOption[];
      index: number;
      pick: (item: MentionOption) => void;
      rect: { left: number; top: number; bottom: number; right: number } | null;
      footerHint?: string;
    }
  | {
      type: 'command';
      items: CommandOption[];
      index: number;
      pick: (item: CommandOption) => void;
      rect: { left: number; top: number; bottom: number; right: number } | null;
      footerHint?: string;
    }
  | null;

// ─── Main component ───────────────────────────────────────────────────────────

interface FinanceCaptureInputProps {
  onCapture: (payload: FinanceCapturePayload) => Promise<void>;
}

export function FinanceCaptureInput({ onCapture }: FinanceCaptureInputProps) {
  const [focused, setFocused] = useState(false);
  const [manualContext, setManualContext] = useState<JobContext | null>(null);
  const [autoSources, setAutoSources] = useState<AutoSource[]>([]);
  const [contextConflict, setContextConflict] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<SuggestionState>(null);
  const suggestionRef = useRef<SuggestionState>(null);
  suggestionRef.current = suggestion;
  const [submitting, setSubmitting] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<() => void>(() => {});

  const effectiveContext: JobContext | null = autoSources.length > 0
    ? autoSources[autoSources.length - 1].jobContext
    : manualContext;

  // ── API data ────────────────────────────────────────────────────────────────

  const { data: apiPeople = [] } = useQuery({ queryKey: ['people'], queryFn: getPeopleList });
  const { data: apiEnvelopes = [] } = useQuery({ queryKey: ['finance', 'envelopes'], queryFn: financeApi.getEnvelopes });
  const { data: jobContexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });

  const allMentions = useMemo(() => {
    const colorMap = buildContextColorMap(jobContexts as JobContextSetting[]);
    return buildMentionOptions(apiPeople as any[], colorMap);
  }, [apiPeople, jobContexts]);

  const allCommands = useMemo(
    () => (apiEnvelopes as Envelope[]).map(envelopeToCommand),
    [apiEnvelopes],
  );

  const mentionsRef = useRef(allMentions);
  const commandsRef = useRef(allCommands);
  mentionsRef.current = allMentions;
  commandsRef.current = allCommands;

  const contextPills = (jobContexts as JobContextSetting[]).map(ctx => ({
    context: ctx.slug,
    label: ctx.name,
    color: ctx.colorHex,
  }));

  // ── Auto source derivation from editor doc ──────────────────────────────────

  const deriveAutoSources = (editor: ReturnType<typeof useEditor>) => {
    if (!editor) return;
    const sources: AutoSource[] = [];
    editor.state.doc.descendants(node => {
      if (node.type.name === 'mention' && node.attrs.jobContext) {
        sources.push({ type: 'person', label: String(node.attrs.id), jobContext: node.attrs.jobContext });
      }
      if (node.type.name === 'envelopeMention' && node.attrs.jobContext) {
        sources.push({ type: 'envelope', label: String(node.attrs.id), jobContext: node.attrs.jobContext });
      }
      return true;
    });
    setAutoSources(sources);
    const ctxs = new Set(sources.map(s => s.jobContext));
    if (ctxs.size > 1) {
      const last = sources[sources.length - 1];
      const token = last.type === 'person' ? `@${last.label}` : `/${last.label}`;
      setContextConflict(`Can't mix contexts — ${token} is set to a different job context.`);
    } else {
      setContextConflict(null);
    }
  };

  // ── Editor suggestions ──────────────────────────────────────────────────────

  const buildSuggestion = <T extends MentionOption | CommandOption>(char: '@' | '/', type: 'mention' | 'command') => ({
    char,
    items: ({ query }: { query: string }) => {
      const q = query.toLowerCase();
      if (type === 'mention') {
        const filtered = mentionsRef.current.filter(c => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q));
        return filtered.slice(0, 6) as unknown as T[];
      }
      const filtered = commandsRef.current.filter(c => c.slug.toLowerCase().includes(q) || c.label.toLowerCase().includes(q));
      return filtered.slice(0, 6) as unknown as T[];
    },
    render: () => {
      const buildRect = (props: any): NonNullable<SuggestionState>['rect'] => {
        const r = props.clientRect?.();
        if (!r) return null;
        return { left: r.left, top: r.top, bottom: r.bottom, right: r.right };
      };
      const pickFn = (props: any) => (item: any) => {
        const attrs: Record<string, any> = type === 'mention'
          ? { id: item.handle, label: item.name, color: item.color, jobContext: item.jobContext ?? null }
          : { id: item.slug, label: item.label, color: item.color, jobContext: item.contextSlug ?? null };
        props.command(attrs);
      };
      const sliceState = (props: any): SuggestionState => {
        if (type === 'mention') {
          const items = props.items as MentionOption[];
          return { type: 'mention', items, index: 0, pick: pickFn(props), rect: buildRect(props) };
        }
        const items = props.items as CommandOption[];
        const total = commandsRef.current.length;
        const hidden = Math.max(0, total - items.length);
        const query = (props.query ?? '').toString();
        const footerHint = query
          ? hidden > 0 ? `+${hidden} more envelopes — keep typing` : undefined
          : `Showing ${items.length} of ${total}. Start typing to filter.`;
        return { type: 'command', items, index: 0, pick: pickFn(props), rect: buildRect(props), footerHint };
      };

      return {
        onStart: (props: any) => setSuggestion(sliceState(props)),
        onUpdate: (props: any) => setSuggestion(prev => {
          const next = sliceState(props);
          if (!next || !prev || prev.type !== next.type) return next;
          return { ...next, index: Math.min(prev.index, Math.max(0, next.items.length - 1)) };
        }),
        onKeyDown: (props: any) => {
          const sug = suggestionRef.current;
          if (!sug) return false;
          const len = sug.items.length;
          if (props.event.key === 'ArrowDown') {
            setSuggestion({ ...sug, index: len > 0 ? (sug.index + 1) % len : 0 } as SuggestionState);
            return true;
          }
          if (props.event.key === 'ArrowUp') {
            setSuggestion({ ...sug, index: len > 0 ? (sug.index - 1 + len) % len : 0 } as SuggestionState);
            return true;
          }
          if (props.event.key === 'Enter' || props.event.key === 'Tab') {
            const item = sug.items[sug.index];
            if (item) (sug.pick as (i: any) => void)(item);
            return true;
          }
          if (props.event.key === 'Escape') {
            setSuggestion(null);
            return true;
          }
          return false;
        },
        onExit: () => setSuggestion(null),
      };
    },
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, blockquote: false, horizontalRule: false, bulletList: false, orderedList: false }),
      Placeholder.configure({ placeholder: 'Log a spend, income, or promise. Try: 1,200 fuel @sally /my-project' }),
      Mention.extend({
        name: 'mention',
        addAttributes() {
          return {
            id: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-id'), renderHTML: attrs => ({ 'data-id': attrs.id }) },
            label: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-label'), renderHTML: attrs => ({ 'data-label': attrs.label }) },
            color: { default: '#D83A2E', parseHTML: el => (el as HTMLElement).getAttribute('data-color') ?? '#D83A2E', renderHTML: attrs => ({ 'data-color': attrs.color }) },
            jobContext: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-context'), renderHTML: attrs => ({ 'data-context': attrs.jobContext }) },
          };
        },
        renderText({ node }) { return `@${node.attrs.id}`; },
        renderHTML({ node, HTMLAttributes }) {
          const color = node.attrs.color || '#D83A2E';
          return [
            'span',
            { ...HTMLAttributes, class: 'mention-chip', style: `background:${color}1F;color:${color};` },
            `@${node.attrs.label || node.attrs.id}`,
          ];
        },
      }).configure({ suggestion: buildSuggestion<MentionOption>('@', 'mention') }),
      Mention.extend({
        name: 'envelopeMention',
        addAttributes() {
          return {
            id: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-id'), renderHTML: attrs => ({ 'data-id': attrs.id }) },
            label: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-label'), renderHTML: attrs => ({ 'data-label': attrs.label }) },
            color: { default: ENVELOPE_COLOR, parseHTML: el => (el as HTMLElement).getAttribute('data-color') ?? ENVELOPE_COLOR, renderHTML: attrs => ({ 'data-color': attrs.color }) },
            jobContext: { default: null, parseHTML: el => (el as HTMLElement).getAttribute('data-context'), renderHTML: attrs => ({ 'data-context': attrs.jobContext }) },
          };
        },
        renderText({ node }) { return `/${node.attrs.id}`; },
        renderHTML({ node, HTMLAttributes }) {
          const color = node.attrs.color || ENVELOPE_COLOR;
          return [
            'span',
            { ...HTMLAttributes, class: 'mention-chip mention-chip--project', style: `background:${color}1F;color:${color};` },
            `/${node.attrs.id}`,
          ];
        },
      }).configure({ suggestion: buildSuggestion<CommandOption>('/', 'command') }),
    ],
    editorProps: {
      attributes: { class: 'prosemirror-input' },
      transformPastedText: normalizeFinanceCapturePaste,
      handleKeyDown: (_view, event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          submitRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      setHasContent(editor.getText().trim().length > 0);
      deriveAutoSources(editor);
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    if (!editor) return;
    const raw = editor.getText().replace(/[⁨⁩​-‏‪-‮﻿]/g, '').trim();
    if (!raw || submitting) return;
    setSubmitting(true);
    try {
      const mentions: string[] = [];
      editor.state.doc.descendants(node => {
        if (node.type.name === 'mention' && node.attrs.id) mentions.push(String(node.attrs.id));
        return true;
      });
      const payload = { raw, meta: { contextHint: effectiveContext ?? undefined, mentions } };
      editor.commands.clearContent();
      setHasContent(false);
      setManualContext(null);
      setAutoSources([]);
      setContextConflict(null);
      setSuggestion(null);
      void onCapture(payload).catch(() => {});
    } finally {
      setSubmitting(false);
    }
  };

  submitRef.current = submit;

  const popoverStyle = useMemo<React.CSSProperties | null>(() => {
    if (!suggestion?.rect || !containerRef.current) return null;
    const containerRect = containerRef.current.getBoundingClientRect();
    return {
      position: 'absolute',
      top: suggestion.rect.bottom - containerRect.top + 4,
      left: suggestion.rect.left - containerRect.left,
      minWidth: 240,
      zIndex: 60,
    };
  }, [suggestion]);

  useEffect(() => {
    return () => { editor?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className={`card-frost relative z-30 transition-all duration-150 ${focused ? 'bg-surface-2 shadow-[0_8px_22px_-12px_rgba(42,36,64,.18)]' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/10 px-3 pt-2.5 pb-2 md:px-4 md:pt-3 md:pb-2.5">
        {contextPills.map(({ context, label, color }) => (
          <ContextPill
            key={context}
            label={label}
            color={color}
            selected={effectiveContext === context}
            onClick={() => {
              setAutoSources([]);
              setContextConflict(null);
              setManualContext(prev => prev === context ? null : context);
            }}
          />
        ))}
        {autoSources.length > 0 && !contextConflict && (
          <span className="ml-0.5 hidden text-[10px] italic text-mute md:inline" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            set by {autoSources.map(source => source.type === 'person' ? `@${source.label}` : `/${source.label}`).join(', ')}
          </span>
        )}
        {contextConflict && (
          <span className="ml-0.5 text-[10px] font-medium text-amber-600" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
            {contextConflict}
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1.5 md:flex">
          <kbd className="rounded-md border border-ink/10 bg-surface-2 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">/envelope</kbd>
          <kbd className="rounded-md border border-ink/10 bg-surface-2 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">@person</kbd>
          <kbd className="rounded-md border border-ink/10 bg-surface-2 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">⌘ ↩</kbd>
        </span>
      </div>

      <div className="relative tt-editor">
        <EditorContent editor={editor} />

        <AnimatePresence>
          {suggestion && popoverStyle && (
            <motion.div
              key="finance-suggestion"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.1 }}
              style={popoverStyle}
              className="overflow-hidden bg-surface border rounded-lg shadow-lg border-stone-200"
            >
              {suggestion.items.length === 0 && suggestion.type === 'command' && (
                <div className="px-3 py-2.5 text-xs italic text-stone-400" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                  No envelopes in the current cycle yet.
                </div>
              )}

              {suggestion.type === 'mention' && suggestion.items.map((option, index) => (
                <button
                  key={option.id}
                  onMouseDown={event => { event.preventDefault(); suggestion.pick(option); }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${index === suggestion.index ? 'bg-stone-50' : 'hover:bg-stone-50'}`}
                >
                  <div
                    className="flex items-center justify-center flex-shrink-0 w-6 h-6 text-white rounded-full"
                    style={{ background: option.color, fontSize: 9, fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui', fontWeight: 700 }}
                  >
                    {option.initials}
                  </div>
                  <span className="text-sm font-medium text-stone-800" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                    {option.name}
                  </span>
                  <span className="ml-1 text-xs text-stone-400" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                    {option.org}
                  </span>
                </button>
              ))}

              {suggestion.type === 'command' && suggestion.items.map((option, index) => (
                <button
                  key={option.slug}
                  onMouseDown={event => { event.preventDefault(); suggestion.pick(option); }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${index === suggestion.index ? 'bg-stone-50' : 'hover:bg-stone-50'}`}
                >
                  <div className="flex-shrink-0 w-2 h-2 rounded-full" style={{ background: option.color }} />
                  <span className="font-mono text-sm text-stone-500">/{option.slug}</span>
                  <span className="ml-1 text-xs text-stone-400" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                    {option.label}
                  </span>
                </button>
              ))}

              {suggestion.footerHint && (
                <div className="border-t border-stone-100 px-3 py-2 text-[11px] italic text-stone-400" style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}>
                  {suggestion.footerHint}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {hasContent && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-between gap-3 px-3 pt-2 pb-3 overflow-hidden border-t border-dashed border-ink/10 md:px-4"
          >
            <span className="hidden text-[11px] text-mute md:inline" style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}>
              Press <kbd className="rounded border border-ink/10 bg-surface-2 px-1 text-[10px] text-ink-2">/</kbd> for envelope ·{' '}
              <kbd className="rounded border border-ink/10 bg-surface-2 px-1 text-[10px] text-ink-2">@</kbd> for counterparty
            </span>
            <button
              onClick={submit}
              disabled={submitting}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-bold text-peach transition-colors hover:bg-evening disabled:cursor-not-allowed disabled:opacity-60"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
            >
              {submitting ? 'Logging…' : 'Capture'}
              <span aria-hidden>↩</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
