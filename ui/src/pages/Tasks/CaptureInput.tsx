import { AnimatePresence, motion } from 'framer-motion';
import { ApiProject, getProjects } from '@/api/tasks.api';
import { CaptureMetadata, JobContext, JobContextSetting } from '@/types';
import { KeyboardEvent, useCallback, useRef, useState } from 'react';

import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';

// ─── Public payload type ──────────────────────────────────────────────────────

export interface CapturePayload {
  raw: string;
  meta: CaptureMetadata;
}

// ─── Autocomplete data ────────────────────────────────────────────────────────
// In production these come from /api/people/ and /api/contexts/ on mount.

interface MentionOption {
  id: string;
  name: string;
  handle: string;
  initials: string;
  org: string;
  jobContext: JobContext;
  color: string;
}

interface CommandOption {
  id: string;         // project id — used as React key
  slug: string;       // project slug  e.g. "tender-q2"
  label: string;      // project title
  color: string;
  contextSlug?: string | null; // inherited job context, if any
}

const TYPE_PILLS = ['Reminder', 'Follow-up', 'Meeting note', 'Idea'];

const PROJECT_COLOR = '#EA580C';

function projectToCommand(p: ApiProject): CommandOption {
  return { id: String(p.id), slug: p.slug || String(p.id), label: p.title, color: PROJECT_COLOR, contextSlug: p.context?.slug ?? null };
}

// ─── Trigger detection ────────────────────────────────────────────────────────

interface TriggerMatch {
  type: 'mention' | 'command';
  query: string;
  start: number;
}

function detectTrigger(text: string, cursorPos: number): TriggerMatch | null {
  const before = text.slice(0, cursorPos);

  const mentionMatch = before.match(/@(\w*)$/);
  if (mentionMatch) {
    return { type: 'mention', query: mentionMatch[1], start: before.lastIndexOf('@') };
  }

  const commandMatch = before.match(/\/(\w*)$/);
  if (commandMatch) {
    return { type: 'command', query: commandMatch[1], start: before.lastIndexOf('/') };
  }

  return null;
}

// ─── Extract @handles from submitted text (raw strings — server resolves IDs) ─

function extractMentionHandles(text: string): string[] {
  const handles: string[] = [];
  const regex = /@(\w+)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const handle = `@${m[1]}`;
    if (!handles.includes(handle)) handles.push(handle);
  }
  return handles;
}

// ─── Autocomplete dropdown ────────────────────────────────────────────────────

interface DropdownProps {
  type: 'mention' | 'command';
  options: (MentionOption | CommandOption)[];
  activeIndex: number;
  onSelect: (option: MentionOption | CommandOption) => void;
}

function AutocompleteDropdown({ type, options, activeIndex, onSelect }: DropdownProps) {
  if (type === 'mention' && options.length === 0) return null;
  if (type === 'command' && options.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.1 }}
        className="absolute left-0 right-0 z-50 mt-1 overflow-hidden bg-white border rounded-lg shadow-lg top-full border-stone-200"
      >
        <div className="px-3 py-2.5 text-xs italic text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          No projects yet — create one in the admin.
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.1 }}
      className="absolute left-0 right-0 z-50 mt-1 overflow-hidden bg-white border rounded-lg shadow-lg top-full border-stone-200"
    >
      {type === 'mention' &&
        (options as MentionOption[]).map((opt, i) => (
          <button
            key={opt.id}
            onMouseDown={e => { e.preventDefault(); onSelect(opt); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
              i === activeIndex ? 'bg-stone-50' : 'hover:bg-stone-50'
            }`}
          >
            <div
              className="flex items-center justify-center flex-shrink-0 w-6 h-6 text-white rounded-full"
              style={{
                background: opt.color,
                fontSize: 9,
                fontFamily: 'Inter, ui-sans-serif',
                fontWeight: 700,
              }}
            >
              {opt.initials}
            </div>
            <span className="text-sm font-medium text-stone-800" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {opt.name}
            </span>
            <span className="ml-1 text-xs text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {opt.org}
            </span>
          </button>
        ))}

      {type === 'command' &&
        (options as CommandOption[]).map((opt, i) => (
          <button
            key={opt.id}
            onMouseDown={e => { e.preventDefault(); onSelect(opt); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
              i === activeIndex ? 'bg-stone-50' : 'hover:bg-stone-50'
            }`}
          >
            <div className="flex-shrink-0 w-2 h-2 rounded-full" style={{ background: opt.color }} />
            <span className="font-mono text-sm text-stone-500">/{opt.slug}</span>
            <span className="ml-1 text-xs text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              — {opt.label}
            </span>
          </button>
        ))}
    </motion.div>
  );
}

// ─── Pills ────────────────────────────────────────────────────────────────────

function ContextPill({
  label, color, selected, onClick,
}: { label: string; color: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all ${
        selected ? 'text-white' : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
      }`}
      style={{
        fontFamily: 'Inter, ui-sans-serif',
        ...(selected ? { background: color } : {}),
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0 transition-colors"
        style={{ background: selected ? 'rgba(255,255,255,0.55)' : color }}
      />
      {label}
    </button>
  );
}

function TypePill({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-all ${
        selected
          ? 'bg-orange-50 border border-orange-200 text-[#EA580C]'
          : 'bg-stone-100 text-stone-400 hover:bg-stone-200'
      }`}
      style={{ fontFamily: 'Inter, ui-sans-serif' }}
    >
      {label}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface CaptureInputProps {
  onCapture: (payload: CapturePayload) => Promise<void>;
}

export function CaptureInput({ onCapture }: CaptureInputProps) {
  interface AutoSource { type: 'project' | 'person'; label: string; jobContext: JobContext }

  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [manualContext, setManualContext] = useState<JobContext | null>(null);
  const [autoSources, setAutoSources] = useState<AutoSource[]>([]);
  const [contextConflict, setContextConflict] = useState<string | null>(null); // conflict warning message
  const [typeHints, setTypeHints] = useState<Set<string>>(new Set());

  // Derived: last auto source wins; fall back to manual pill selection
  const effectiveContext: JobContext | null = autoSources.length > 0
    ? autoSources[autoSources.length - 1].jobContext
    : manualContext;
  const [autocomplete, setAutocomplete] = useState<{
    type: 'mention' | 'command';
    options: (MentionOption | CommandOption)[];
    activeIndex: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── API data ────────────────────────────────────────────────────────────────

  const { data: apiPeople = [] } = useQuery({
    queryKey: ['people'],
    queryFn: getPeopleList,
  });

  const { data: apiProjects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: getJobContexts,
  });

  const contextColorMap = (jobContexts as JobContextSetting[]).reduce(
    (acc, ctx) => {
      acc[ctx.slug] = ctx.colorHex;
      return acc;
    },
    {} as Record<string, string>
  );

  const allMentions: MentionOption[] = (apiPeople as any[]).map(c => ({
    id: String(c.id),
    name: c.full_name ?? c.name ?? '',
    handle: String(c.handle ?? '').trim(),
    initials: (c.full_name ?? c.name ?? '?').split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase(),
    org: c.organisation?.name ?? '',
    jobContext: (c.context?.slug ?? '') as JobContext,
    color: contextColorMap[c.context?.slug ?? ''] ?? '#64748B',
  })).filter(c => c.handle.length > 0);

  const allCommands: CommandOption[] = (apiProjects as ApiProject[]).map(projectToCommand);

  const contextPills = (jobContexts as JobContextSetting[]).map(ctx => ({
    context: ctx.slug,
    label: ctx.name,
    color: ctx.colorHex,
  }));

  // ── Autocomplete filtering ──────────────────────────────────────────────────

  const updateAutocomplete = useCallback((value: string, cursorPos: number) => {
    const trigger = detectTrigger(value, cursorPos);
    if (!trigger) { setAutocomplete(null); return; }

    if (trigger.type === 'mention') {
      const q = trigger.query.toLowerCase();
      const filtered = allMentions.filter(
        c => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q)
      );
      setAutocomplete(
        filtered.length > 0
          ? { type: 'mention', options: filtered.slice(0, 6), activeIndex: 0 }
          : null
      );
    } else {
      const q = trigger.query.toLowerCase();
      const filtered = allCommands.filter(
        c => c.slug.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
      );
      // Always show the dropdown for commands — even when empty, so user sees "no projects" hint
      setAutocomplete({ type: 'command', options: filtered, activeIndex: 0 });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMentions, allCommands]);

  // ── Auto source management ──────────────────────────────────────────────────

  const addAutoSource = (incoming: AutoSource) => {
    setAutoSources(prev => {
      const existingContexts = new Set(prev.map(s => s.jobContext));
      // Allow if no existing sources, or all existing sources share the same context as incoming
      if (existingContexts.size === 0 || (existingContexts.size === 1 && existingContexts.has(incoming.jobContext))) {
        setContextConflict(null);
        return [...prev.filter(s => !(s.type === incoming.type && s.label === incoming.label)), incoming];
      }
      // Conflict — existing sources are from a different context
      const conflictingToken = prev[prev.length - 1].type === 'person'
        ? `@${prev[prev.length - 1].label}`
        : `/${prev[prev.length - 1].label}`;
      setContextConflict(
        `Can't mix contexts — ${conflictingToken} is already set to a different job context.`
      );
      return prev; // reject the new source
    });
  };

  // ── Apply selected option ───────────────────────────────────────────────────

  const applyOption = useCallback(
    (option: MentionOption | CommandOption) => {
      const cursorPos = textareaRef.current?.selectionStart ?? text.length;
      const trigger = detectTrigger(text, cursorPos);
      if (!trigger) return;

      const before = text.slice(0, trigger.start);
      const after = text.slice(cursorPos);
      let replacement: string;

      if (trigger.type === 'mention') {
        const person = option as MentionOption;
        replacement = `@${person.handle} `;
        if (person.jobContext) {
          addAutoSource({ type: 'person', label: person.handle, jobContext: person.jobContext });
        }
      } else {
        const cmd = option as CommandOption;
        replacement = `/${cmd.slug} `;
        if (cmd.contextSlug) {
          addAutoSource({ type: 'project', label: cmd.slug, jobContext: cmd.contextSlug as JobContext });
        }
      }

      const newText = before + replacement + after;
      setText(newText);
      setAutocomplete(null);

      const newCursor = trigger.start + replacement.length;
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(newCursor, newCursor);
          textareaRef.current.focus();
        }
      });
    },
    [text]
  );

  // ── Keyboard ────────────────────────────────────────────────────────────────

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocomplete) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAutocomplete(prev =>
          prev ? { ...prev, activeIndex: (prev.activeIndex + 1) % prev.options.length } : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAutocomplete(prev =>
          prev
            ? { ...prev, activeIndex: (prev.activeIndex - 1 + prev.options.length) % prev.options.length }
            : null
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const opt = autocomplete.options[autocomplete.activeIndex];
        if (opt) applyOption(opt);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocomplete(null);
        return;
      }
    }

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  // ── Change ──────────────────────────────────────────────────────────────────

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    const el = textareaRef.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }

    // Drop any auto sources whose token is no longer present in the text
    setAutoSources(prev => {
      const remaining = prev.filter(s => {
        const token = s.type === 'person' ? `@${s.label}` : `/${s.label}`;
        return val.includes(token);
      });
      if (remaining.length < prev.length) setContextConflict(null);
      return remaining;
    });

    updateAutocomplete(val, e.target.selectionStart);
  };

  // ── Submit ──────────────────────────────────────────────────────────────────

  const submit = async () => {
    // Strip invisible Unicode bidi/directional characters injected by apps like WhatsApp
    // e.g. @Jane Doe → @H=Jane Doe  (U+2068 / U+2069 removed)
    const trimmed = text.replace(/[\u2068\u2069\u200b-\u200f\u202a-\u202e\ufeff]/g, '').trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCapture({
        raw: trimmed,
        meta: {
          contextHint: effectiveContext ?? undefined,
          typeHints: Array.from(typeHints),
          mentions: extractMentionHandles(trimmed),
        },
      });
      // Only clear on success — on error the text stays so the user can retry
      setText('');
      setManualContext(null);
      setAutoSources([]);
      setContextConflict(null);
      setTypeHints(new Set());
      setAutocomplete(null);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    } catch {
      // Parent handles error display; we just stay put
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`bg-white border rounded-lg transition-all duration-150 ${
        focused ? 'border-stone-300 shadow-sm' : 'border-stone-200'
      }`}
    >
      {/* ── Quick context pills ─────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 flex-wrap px-4 pt-3 pb-2.5 border-b border-stone-100">
        {contextPills.map(({ context, label, color }) => (
          <ContextPill
            key={context}
            label={label}
            color={color}
            selected={effectiveContext === context}
            onClick={() => {
              setAutoSources([]); // manual override clears all auto locks
              setContextConflict(null);
              setManualContext(prev => prev === context ? null : context);
            }}
          />
        ))}
        {autoSources.length > 0 && !contextConflict && (
          <span className="text-[10px] text-stone-400 italic ml-0.5" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            set by {autoSources.map(s => s.type === 'person' ? `@${s.label}` : `/${s.label}`).join(', ')}
          </span>
        )}
        {contextConflict && (
          <span className="text-[10px] text-amber-500 font-medium ml-0.5" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            ⚠ {contextConflict}
          </span>
        )}
        <div className="w-px h-3 bg-stone-200 mx-0.5" />
        {TYPE_PILLS.map(label => (
          <TypePill
            key={label}
            label={label}
            selected={typeHints.has(label)}
            onClick={() =>
              setTypeHints(prev => {
                const next = new Set(prev);
                if (next.has(label)) next.delete(label); else next.add(label);
                return next;
              })
            }
          />
        ))}
      </div>

      {/* ── Textarea + autocomplete ──────────────────────────────────────── */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            // Delay so onMouseDown on dropdown items fires first
            setTimeout(() => setAutocomplete(null), 150);
          }}
          placeholder="Dump anything here — tasks, notes, reminders. Use @ for people, / for projects."
          rows={2}
          className="w-full px-4 pt-3 pb-2 text-sm leading-relaxed bg-transparent outline-none resize-none text-stone-800 placeholder-stone-400"
          style={{ fontFamily: 'Inter, ui-sans-serif', minHeight: '72px', maxHeight: '240px' }}
        />

        <AnimatePresence>
          {autocomplete && (
            <AutocompleteDropdown
              type={autocomplete.type}
              options={autocomplete.options}
              activeIndex={autocomplete.activeIndex}
              onSelect={applyOption}
            />
          )}
        </AnimatePresence>
      </div>

      {/* ── Action row ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {text.trim().length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-between px-4 pt-1 pb-3 overflow-hidden"
          >

            <button
              onClick={submit}
              disabled={submitting}
              className="px-3.5 py-1.5 bg-[#EA580C] text-white text-xs font-bold rounded-md hover:bg-orange-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {submitting ? 'Sending…' : 'Capture'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>


    </div>
  );
}
