import { AnimatePresence, motion } from 'framer-motion';
import { ApiProject, getProjects } from '@/api/tasks.api';
import { CaptureMetadata, JobContext, JobContextSetting } from '@/types';
import { useEffect, useMemo, useRef, useState } from 'react';

import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';
import {
  buildContextColorMap,
  buildMentionOptions,
  type MentionOption,
  type CommandOption,
} from '@/components/capture/captureHelpers';
import { ContextPill } from '@/components/capture/ContextPill';

import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import Placeholder from '@tiptap/extension-placeholder';

// ─── Public payload type ──────────────────────────────────────────────────────

export interface CapturePayload {
  raw: string;
  meta: CaptureMetadata;
}

const PROJECT_COLOR = '#EA580C';

function projectToCommand(p: ApiProject): CommandOption {
  return {
    slug: p.slug || String(p.id),
    label: p.title,
    color: PROJECT_COLOR,
    contextSlug: p.context?.slug ?? null,
  };
}

interface CaptureInputProps {
  onCapture: (payload: CapturePayload) => Promise<void>;
  defaultContext?: JobContext | null;
  seedText?: string;
  submitLabel?: string;
  showSubmitShortcut?: boolean;
  showProjectHint?: boolean;
}

interface AutoSource {
  type: 'project' | 'person';
  label: string;
  jobContext: JobContext;
}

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

export function CaptureInput({
  onCapture,
  defaultContext = null,
  seedText = '',
  submitLabel = 'Capture',
  showSubmitShortcut = true,
  showProjectHint = true,
}: CaptureInputProps) {
  const [focused, setFocused] = useState(false);
  const [manualContext, setManualContext] = useState<JobContext | null>(defaultContext);
  const [autoSources, setAutoSources] = useState<AutoSource[]>([]);
  const [contextConflict, setContextConflict] = useState<string | null>(null);
  const effectiveContext: JobContext | null =
    autoSources.length > 0 ? autoSources[autoSources.length - 1].jobContext : manualContext;
  const [suggestion, setSuggestion] = useState<SuggestionState>(null);
  const suggestionRef = useRef<SuggestionState>(null);
  suggestionRef.current = suggestion;
  const [submitting, setSubmitting] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<() => void>(() => {});
  const seedTextRef = useRef(seedText);
  const previousSeedTextRef = useRef(seedText);
  seedTextRef.current = seedText;

  // ── API data ────────────────────────────────────────────────────────────────

  const { data: apiPeople = [] } = useQuery({ queryKey: ['people'], queryFn: getPeopleList });
  const { data: apiProjects = [] } = useQuery({ queryKey: ['projects'], queryFn: getProjects });
  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const allMentions = useMemo(() => {
    const colorMap = buildContextColorMap(jobContexts as JobContextSetting[]);
    return buildMentionOptions(apiPeople as any[], colorMap);
  }, [apiPeople, jobContexts]);
  const allCommands: CommandOption[] = useMemo(
    () => (apiProjects as ApiProject[]).map(projectToCommand),
    [apiProjects],
  );

  // Refs so suggestion plugins (created once) read latest data without re-init.
  const mentionsRef = useRef(allMentions);
  const commandsRef = useRef(allCommands);
  mentionsRef.current = allMentions;
  commandsRef.current = allCommands;

  const contextPills = (jobContexts as JobContextSetting[]).map((ctx) => ({
    context: ctx.slug,
    label: ctx.name,
    color: ctx.colorHex,
  }));

  useEffect(() => {
    setManualContext(defaultContext);
    setAutoSources([]);
    setContextConflict(null);
  }, [defaultContext]);

  const hasSubmittableText = (text: string) => {
    const clean = text.trim();
    const seed = seedTextRef.current.trim();
    if (!clean) return false;
    if (!seed) return true;
    return clean.replace(seed, '').trim().length > 0;
  };

  // ── Auto source derivation from editor doc ──────────────────────────────────

  const deriveAutoSources = (editor: ReturnType<typeof useEditor>) => {
    if (!editor) return;
    const sources: AutoSource[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'mention' && node.attrs.jobContext) {
        sources.push({
          type: 'person',
          label: String(node.attrs.id),
          jobContext: node.attrs.jobContext,
        });
      }
      if (node.type.name === 'projectMention' && node.attrs.jobContext) {
        sources.push({
          type: 'project',
          label: String(node.attrs.id),
          jobContext: node.attrs.jobContext,
        });
      }
      return true;
    });
    setAutoSources(sources);
    const ctxs = new Set(sources.map((s) => s.jobContext));
    if (ctxs.size > 1) {
      const last = sources[sources.length - 1];
      const tok = last.type === 'person' ? `@${last.label}` : `/${last.label}`;
      setContextConflict(`Can't mix contexts — ${tok} is set to a different job context.`);
    } else {
      setContextConflict(null);
    }
  };

  // ── Editor ──────────────────────────────────────────────────────────────────

  const buildSuggestion = <T extends MentionOption | CommandOption>(
    char: '@' | '/',
    type: 'mention' | 'command',
  ) => ({
    char,
    items: ({ query }: { query: string }) => {
      const q = query.toLowerCase();
      if (type === 'mention') {
        const all = mentionsRef.current;
        const filtered = all.filter(
          (c) => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q),
        );
        return filtered.slice(0, 6) as unknown as T[];
      }
      const all = commandsRef.current;
      const filtered = all.filter(
        (c) => c.slug.toLowerCase().includes(q) || c.label.toLowerCase().includes(q),
      );
      return filtered.slice(0, 6) as unknown as T[];
    },
    render: () => {
      const buildRect = (
        props: any,
      ): SuggestionState extends null ? never : NonNullable<SuggestionState>['rect'] => {
        const r = props.clientRect?.();
        if (!r) return null;
        return { left: r.left, top: r.top, bottom: r.bottom, right: r.right };
      };
      const pickFn = (props: any) => (item: any) => {
        const attrs: Record<string, any> =
          type === 'mention'
            ? {
                id: item.handle,
                label: item.name,
                color: item.color,
                jobContext: item.jobContext ?? null,
              }
            : {
                id: item.slug,
                label: item.label,
                color: item.color,
                jobContext: item.contextSlug ?? null,
              };
        props.command(attrs);
      };
      const sliceState = (props: any): SuggestionState => {
        if (type === 'mention') {
          const items = props.items as MentionOption[];
          return {
            type: 'mention',
            items,
            index: 0,
            pick: pickFn(props),
            rect: buildRect(props),
            footerHint: undefined,
          };
        }
        const items = props.items as CommandOption[];
        const total = commandsRef.current.length;
        const q = (props.query ?? '').toString();
        const hidden = total - items.length;
        const footerHint = q
          ? hidden > 0
            ? `+${hidden} more — keep typing to narrow`
            : undefined
          : `Showing ${items.length} of ${total}. Start typing to filter.`;
        return {
          type: 'command',
          items,
          index: 0,
          pick: pickFn(props),
          rect: buildRect(props),
          footerHint,
        };
      };

      return {
        onStart: (props: any) => setSuggestion(sliceState(props)),
        onUpdate: (props: any) =>
          setSuggestion((prev) => {
            const next = sliceState(props);
            if (!next || !prev || prev.type !== next.type) return next;
            return { ...next, index: Math.min(prev.index, Math.max(0, next.items.length - 1)) };
          }),
        onKeyDown: (props: any) => {
          const sug = suggestionRef.current;
          if (!sug) return false;
          const len = sug.items.length;
          if (props.event.key === 'ArrowDown') {
            setSuggestion({
              ...sug,
              index: len > 0 ? (sug.index + 1) % len : 0,
            } as SuggestionState);
            return true;
          }
          if (props.event.key === 'ArrowUp') {
            setSuggestion({
              ...sug,
              index: len > 0 ? (sug.index - 1 + len) % len : 0,
            } as SuggestionState);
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

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: false,
          codeBlock: false,
          blockquote: false,
          horizontalRule: false,
          bulletList: false,
          orderedList: false,
        }),
        Placeholder.configure({ placeholder: 'Capture something. Use @people or /projects.' }),
        Mention.extend({
          name: 'mention',
          addAttributes() {
            return {
              id: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-id'),
                renderHTML: (a) => ({ 'data-id': a.id }),
              },
              label: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-label'),
                renderHTML: (a) => ({ 'data-label': a.label }),
              },
              color: {
                default: '#E8540D',
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-color') ?? '#E8540D',
                renderHTML: (a) => ({ 'data-color': a.color }),
              },
              jobContext: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-context'),
                renderHTML: (a) => ({ 'data-context': a.jobContext }),
              },
            };
          },
          renderText({ node }) {
            return `@${node.attrs.id}`;
          },
          renderHTML({ node, HTMLAttributes }) {
            const color = node.attrs.color || '#E8540D';
            return [
              'span',
              {
                ...HTMLAttributes,
                class: 'mention-chip',
                style: `background:${color}1F;color:${color};`,
              },
              `@${node.attrs.label || node.attrs.id}`,
            ];
          },
        }).configure({ suggestion: buildSuggestion<MentionOption>('@', 'mention') }),
        Mention.extend({
          name: 'projectMention',
          addAttributes() {
            return {
              id: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-id'),
                renderHTML: (a) => ({ 'data-id': a.id }),
              },
              label: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-label'),
                renderHTML: (a) => ({ 'data-label': a.label }),
              },
              color: {
                default: PROJECT_COLOR,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-color') ?? PROJECT_COLOR,
                renderHTML: (a) => ({ 'data-color': a.color }),
              },
              jobContext: {
                default: null,
                parseHTML: (el) => (el as HTMLElement).getAttribute('data-context'),
                renderHTML: (a) => ({ 'data-context': a.jobContext }),
              },
            };
          },
          renderText({ node }) {
            return `/${node.attrs.id}`;
          },
          renderHTML({ node, HTMLAttributes }) {
            const color = node.attrs.color || PROJECT_COLOR;
            return [
              'span',
              {
                ...HTMLAttributes,
                class: 'mention-chip mention-chip--project',
                style: `background:${color}1F;color:${color};`,
              },
              `/${node.attrs.id}`,
            ];
          },
        }).configure({ suggestion: buildSuggestion<CommandOption>('/', 'command') }),
      ],
      editorProps: {
        attributes: {
          class: 'prosemirror-input',
        },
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
        setHasContent(hasSubmittableText(editor.getText()));
        deriveAutoSources(editor);
      },
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [],
  );

  // ── Submit ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!editor || !seedText) return;
    const current = editor
      .getText()
      .replace(/[⁨⁩​-‏‪-‮﻿]/g, '')
      .trim();
    const previousSeed = previousSeedTextRef.current.trim();
    const nextSeed = seedText.trim();
    if (current && current !== previousSeed) {
      previousSeedTextRef.current = seedText;
      return;
    }
    editor.commands.setContent(seedText);
    setHasContent(false);
    previousSeedTextRef.current = seedText;
  }, [editor, seedText]);

  const submit = async () => {
    if (!editor) return;
    const raw = editor
      .getText()
      .replace(/[⁨⁩​-‏‪-‮﻿]/g, '')
      .trim();
    if (!hasSubmittableText(raw) || submitting) return;
    setSubmitting(true);
    try {
      const mentions: string[] = [];
      editor.state.doc.descendants((n) => {
        if (n.type.name === 'mention' && n.attrs.id) mentions.push(String(n.attrs.id));
        return true;
      });
      await onCapture({
        raw,
        meta: {
          contextHint: effectiveContext ?? undefined,
          typeHints: [],
          mentions,
        },
      });
      editor.commands.setContent(seedText);
      setHasContent(false);
      setManualContext(defaultContext);
      setAutoSources([]);
      setContextConflict(null);
      setSuggestion(null);
    } catch {
      // Parent shows error, keep content.
    } finally {
      setSubmitting(false);
    }
  };

  submitRef.current = submit;

  // Suggestion popover position relative to container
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
    return () => {
      editor?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className={`card-frost relative z-30 transition-all duration-150 ${focused ? 'bg-white/80 shadow-[0_8px_22px_-12px_rgba(42,36,64,.18)]' : ''}`}
    >
      {/* ── Quick context pills ─────────────────────────────────────────── */}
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
              setManualContext((prev) => (prev === context ? null : context));
            }}
          />
        ))}
        {autoSources.length > 0 && !contextConflict && (
          <span
            className="ml-0.5 hidden text-[10px] italic text-stone-400 md:inline"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            set by{' '}
            {autoSources
              .map((s) => (s.type === 'person' ? `@${s.label}` : `/${s.label}`))
              .join(', ')}
          </span>
        )}
        {contextConflict && (
          <span
            className="ml-0.5 text-[10px] font-medium text-amber-500"
            style={{ fontFamily: 'Inter, ui-sans-serif' }}
          >
            ⚠ {contextConflict}
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1.5 md:flex">
          {showProjectHint && (
            <kbd className="rounded-md border border-ink/10 bg-white/60 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">
              /project
            </kbd>
          )}
          <kbd className="rounded-md border border-ink/10 bg-white/60 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">
            @person
          </kbd>
          <kbd className="rounded-md border border-ink/10 bg-white/60 px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-2">
            ⌘ ↩
          </kbd>
        </span>
      </div>

      {/* ── Editor ──────────────────────────────────────────────────────── */}
      <div className="relative tt-editor">
        <EditorContent editor={editor} />

        <AnimatePresence>
          {suggestion && popoverStyle && (
            <motion.div
              key="suggestion"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.1 }}
              style={popoverStyle}
              className="overflow-hidden rounded-lg border border-stone-200 bg-white shadow-lg"
            >
              {suggestion.items.length === 0 && suggestion.type === 'command' && (
                <div
                  className="px-3 py-2.5 text-xs italic text-stone-400"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  No projects yet — create one from Tasks.
                </div>
              )}

              {suggestion.type === 'mention' &&
                suggestion.items.map((opt, i) => (
                  <button
                    key={opt.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      suggestion.pick(opt);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${i === suggestion.index ? 'bg-stone-50' : 'hover:bg-stone-50'}`}
                  >
                    <div
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-white"
                      style={{
                        background: opt.color,
                        fontSize: 9,
                        fontFamily: 'Inter, ui-sans-serif',
                        fontWeight: 700,
                      }}
                    >
                      {opt.initials}
                    </div>
                    <span
                      className="text-sm font-medium text-stone-800"
                      style={{ fontFamily: 'Inter, ui-sans-serif' }}
                    >
                      {opt.name}
                    </span>
                    <span
                      className="ml-1 text-xs text-stone-400"
                      style={{ fontFamily: 'Inter, ui-sans-serif' }}
                    >
                      {opt.org}
                    </span>
                  </button>
                ))}

              {suggestion.type === 'command' &&
                suggestion.items.map((opt, i) => (
                  <button
                    key={opt.slug}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      suggestion.pick(opt);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${i === suggestion.index ? 'bg-stone-50' : 'hover:bg-stone-50'}`}
                  >
                    <div
                      className="h-2 w-2 flex-shrink-0 rounded-full"
                      style={{ background: opt.color }}
                    />
                    <span className="font-mono text-sm text-stone-500">/{opt.slug}</span>
                    <span
                      className="ml-1 text-xs text-stone-400"
                      style={{ fontFamily: 'Inter, ui-sans-serif' }}
                    >
                      {opt.label}
                    </span>
                  </button>
                ))}

              {suggestion.footerHint && (
                <div
                  className="border-t border-stone-100 px-3 py-2 text-[11px] italic text-stone-400"
                  style={{ fontFamily: 'Inter, ui-sans-serif' }}
                >
                  {suggestion.footerHint}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Action row ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {hasContent && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-between gap-3 overflow-hidden px-3 pt-1 pb-3 md:px-4"
          >
            <span
              className="hidden text-[11px] text-mute md:inline"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {showProjectHint && (
                <>
                  Press{' '}
                  <kbd className="rounded border border-ink/10 bg-white/60 px-1 font-mono text-[10px] text-ink-2">
                    /
                  </kbd>{' '}
                  for project ·{' '}
                </>
              )}
              <kbd className="rounded border border-ink/10 bg-white/60 px-1 font-mono text-[10px] text-ink-2">
                @
              </kbd>{' '}
              for person
            </span>
            <button
              onClick={submit}
              disabled={submitting}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {submitting ? 'Sending…' : submitLabel}
              {showSubmitShortcut && <span aria-hidden>↩</span>}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
