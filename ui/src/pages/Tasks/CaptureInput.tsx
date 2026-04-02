import { AnimatePresence, motion } from 'framer-motion';
import { KeyboardEvent, useCallback, useRef, useState } from 'react';

import { CaptureMetadata, JobContext } from '@/types';
import { DUMMY_CONTACTS } from '@/data/dummy';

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
  initials: string;
  org: string;
  jobContext: JobContext;
}

interface CommandOption {
  context: JobContext;
  command: string;    // text after /  e.g. "canonical"
  label: string;      // display name  e.g. "Job A"
  color: string;
}

const ALL_MENTIONS: MentionOption[] = DUMMY_CONTACTS.map(c => ({
  id: c.id,
  name: c.name,
  initials: c.initials,
  org: c.org,
  jobContext: c.jobContext,
}));

const COMMANDS: CommandOption[] = [
  { context: 'canonical',         command: 'canonical', label: 'Job A',    color: '#0EA5E9' },
  { context: 'precision_drones',  command: 'precision', label: 'Job B',    color: '#10B981' },
  { context: 'personal',          command: 'personal',  label: 'Personal', color: '#8B5CF6' },
];

const TYPE_PILLS = ['Reminder', 'Follow-up', 'Meeting note', 'Idea'];

const CONTEXT_COLOR: Record<JobContext, string> = {
  canonical:        '#0EA5E9',
  precision_drones: '#10B981',
  personal:         '#8B5CF6',
};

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

// ─── Extract @mentions from submitted text ────────────────────────────────────

function extractMentions(text: string): string[] {
  const ids: string[] = [];
  const regex = /@(\w+(?:\s\w+)*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const query = m[1].toLowerCase();
    const found = ALL_MENTIONS.find(c => c.name.toLowerCase().startsWith(query));
    if (found && !ids.includes(found.id)) ids.push(found.id);
  }
  return ids;
}

// ─── Autocomplete dropdown ────────────────────────────────────────────────────

interface DropdownProps {
  type: 'mention' | 'command';
  options: (MentionOption | CommandOption)[];
  activeIndex: number;
  onSelect: (option: MentionOption | CommandOption) => void;
}

function AutocompleteDropdown({ type, options, activeIndex, onSelect }: DropdownProps) {
  if (options.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.1 }}
      className="absolute left-0 right-0 top-full mt-1 z-50 bg-white border border-stone-200 rounded-lg shadow-lg overflow-hidden"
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
              className="w-6 h-6 rounded-full flex items-center justify-center text-white flex-shrink-0"
              style={{
                background: CONTEXT_COLOR[opt.jobContext],
                fontSize: 9,
                fontFamily: 'Inter, ui-sans-serif',
                fontWeight: 700,
              }}
            >
              {opt.initials}
            </div>
            <span className="text-sm text-stone-800 font-medium" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {opt.name}
            </span>
            <span className="text-xs text-stone-400 ml-1" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {opt.org}
            </span>
          </button>
        ))}

      {type === 'command' &&
        (options as CommandOption[]).map((opt, i) => (
          <button
            key={opt.command}
            onMouseDown={e => { e.preventDefault(); onSelect(opt); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
              i === activeIndex ? 'bg-stone-50' : 'hover:bg-stone-50'
            }`}
          >
            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: opt.color }} />
            <span className="text-sm text-stone-500 font-mono">/{opt.command}</span>
            <span className="text-xs text-stone-400 ml-1" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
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
  onCapture: (payload: CapturePayload) => void;
}

export function CaptureInput({ onCapture }: CaptureInputProps) {
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [contextHint, setContextHint] = useState<JobContext | null>(null);
  const [typeHints, setTypeHints] = useState<Set<string>>(new Set());
  const [autocomplete, setAutocomplete] = useState<{
    type: 'mention' | 'command';
    options: (MentionOption | CommandOption)[];
    activeIndex: number;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Autocomplete filtering ──────────────────────────────────────────────────

  const updateAutocomplete = useCallback((value: string, cursorPos: number) => {
    const trigger = detectTrigger(value, cursorPos);
    if (!trigger) { setAutocomplete(null); return; }

    if (trigger.type === 'mention') {
      const q = trigger.query.toLowerCase();
      const filtered = ALL_MENTIONS.filter(c => c.name.toLowerCase().includes(q));
      setAutocomplete(
        filtered.length > 0
          ? { type: 'mention', options: filtered.slice(0, 6), activeIndex: 0 }
          : null
      );
    } else {
      const q = trigger.query.toLowerCase();
      const filtered = COMMANDS.filter(
        c => c.command.startsWith(q) || c.label.toLowerCase().startsWith(q)
      );
      setAutocomplete(
        filtered.length > 0
          ? { type: 'command', options: filtered, activeIndex: 0 }
          : null
      );
    }
  }, []);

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
        replacement = `@${(option as MentionOption).name} `;
      } else {
        const cmd = option as CommandOption;
        replacement = `/${cmd.command} `;
        setContextHint(cmd.context);  // sync pill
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
    updateAutocomplete(val, e.target.selectionStart);
  };

  // ── Submit ──────────────────────────────────────────────────────────────────

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onCapture({
      raw: trimmed,
      meta: {
        contextHint: contextHint ?? undefined,
        typeHints: Array.from(typeHints),
        mentions: extractMentions(trimmed),
      },
    });
    setText('');
    setContextHint(null);
    setTypeHints(new Set());
    setAutocomplete(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  return (
    <div
      className={`bg-white border rounded-lg transition-all duration-150 ${
        focused ? 'border-stone-300 shadow-sm' : 'border-stone-200'
      }`}
    >
      {/* ── Quick context pills ─────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 flex-wrap px-4 pt-3 pb-2.5 border-b border-stone-100">
        {COMMANDS.map(cmd => (
          <ContextPill
            key={cmd.context}
            label={cmd.label}
            color={cmd.color}
            selected={contextHint === cmd.context}
            onClick={() => setContextHint(prev => prev === cmd.context ? null : cmd.context)}
          />
        ))}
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
          placeholder="Dump anything here — tasks, notes, reminders. Use @ for people, / for context."
          rows={2}
          className="w-full px-4 pt-3 pb-2 text-sm text-stone-800 placeholder-stone-400 resize-none outline-none bg-transparent leading-relaxed"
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
            className="flex items-center justify-between px-4 pb-3 pt-1 overflow-hidden"
          >
            <span className="text-[11px] text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              ⌘↵ to send
            </span>
            <button
              onClick={submit}
              className="px-3.5 py-1.5 bg-[#EA580C] text-white text-xs font-bold rounded-md hover:bg-orange-700 transition-colors"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              Capture
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
