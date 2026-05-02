/**
 * FinanceCaptureInput
 *
 * Finance-specific capture surface. Separate component from Tasks/CaptureInput
 * because these track different things and call different agents.
 *
 * Supports @ for people and / for envelopes:
 *   "send @wife 900 for butchery"
 *   "paid 2k at supermarket /groceries"
 *
 * Payload emitted to parent: { raw, meta: { contextHint, mentions } }
 * Parent calls /api/finance/transactions/capture/ with raw + job_context.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Envelope, financeApi } from '@/api/finance.api';
import { JobContext, JobContextSetting } from '@/types';
import { KeyboardEvent, useCallback, useRef, useState } from 'react';

import { getJobContexts } from '@/api/contexts.api';
import { getPeopleList } from '@/api/people.api';
import { useQuery } from '@tanstack/react-query';
import {
  detectTrigger,
  extractMentionHandles,
  buildContextColorMap,
  buildMentionOptions,
  type MentionOption,
  type CommandOption,
} from '@/components/capture/captureHelpers';
import { ContextPill } from '@/components/capture/ContextPill';
import { AutocompleteDropdown } from '@/components/capture/AutocompleteDropdown';
import { slugify } from '@/pages/Finance/settings/_shared';

// ─── Payload ──────────────────────────────────────────────────────────────────

export interface FinanceCapturePayload {
  raw: string;
  meta: {
    contextHint?: JobContext;
    mentions: string[];
  };
}

const ENVELOPE_COLOR = '#EA580C';

function envelopeToCommand(e: Envelope): CommandOption {
  return { slug: slugify(e.name), label: e.name, color: ENVELOPE_COLOR, contextSlug: e.context_slug ?? null };
}

// ─── Main component ───────────────────────────────────────────────────────────

interface FinanceCaptureInputProps {
  onCapture: (payload: FinanceCapturePayload) => Promise<void>;
}

export function FinanceCaptureInput({ onCapture }: FinanceCaptureInputProps) {
  interface AutoSource { type: 'envelope' | 'person'; label: string; jobContext: JobContext }

  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [manualContext, setManualContext] = useState<JobContext | null>(null);
  const [autoSources, setAutoSources] = useState<AutoSource[]>([]);
  const [contextConflict, setContextConflict] = useState<string | null>(null);
  const [autocomplete, setAutocomplete] = useState<{
    type: 'mention' | 'command';
    options: (MentionOption | CommandOption)[];
    activeIndex: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const effectiveContext: JobContext | null = autoSources.length > 0
    ? autoSources[autoSources.length - 1].jobContext
    : manualContext;

  // ── API data ────────────────────────────────────────────────────────────────

  const { data: apiPeople = [] } = useQuery({ queryKey: ['people'], queryFn: getPeopleList });
  const { data: apiEnvelopes = [] } = useQuery({ queryKey: ['finance', 'envelopes'], queryFn: financeApi.getEnvelopes });
  const { data: jobContexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });

  const contextColorMap = buildContextColorMap(jobContexts as JobContextSetting[]);
  const allMentions = buildMentionOptions(apiPeople as any[], contextColorMap);
  const allCommands: CommandOption[] = (apiEnvelopes as Envelope[]).map(envelopeToCommand);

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
      setAutocomplete(filtered.length > 0 ? { type: 'mention', options: filtered.slice(0, 6), activeIndex: 0 } : null);
    } else {
      const q = trigger.query.toLowerCase();
      const filtered = allCommands.filter(
        c => c.slug.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
      );
      setAutocomplete({ type: 'command', options: filtered, activeIndex: 0 });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMentions, allCommands]);

  // ── Auto source management ──────────────────────────────────────────────────

  const addAutoSource = (incoming: AutoSource) => {
    setAutoSources(prev => {
      const existingContexts = new Set(prev.map(s => s.jobContext));
      if (existingContexts.size === 0 || (existingContexts.size === 1 && existingContexts.has(incoming.jobContext))) {
        setContextConflict(null);
        return [...prev.filter(s => !(s.type === incoming.type && s.label === incoming.label)), incoming];
      }
      const conflictingToken = prev[prev.length - 1].type === 'person'
        ? `@${prev[prev.length - 1].label}`
        : `/${prev[prev.length - 1].label}`;
      setContextConflict(`Can't mix contexts — ${conflictingToken} is already set to a different job context.`);
      return prev;
    });
  };

  // ── Apply selected autocomplete option ─────────────────────────────────────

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
        if (person.jobContext) addAutoSource({ type: 'person', label: person.handle, jobContext: person.jobContext });
      } else {
        const cmd = option as CommandOption;
        replacement = `/${cmd.slug} `;
        if (cmd.contextSlug) {
          addAutoSource({ type: 'envelope', label: cmd.slug, jobContext: cmd.contextSlug as JobContext });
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
        setAutocomplete(prev => prev ? { ...prev, activeIndex: (prev.activeIndex + 1) % prev.options.length } : null);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAutocomplete(prev =>
          prev ? { ...prev, activeIndex: (prev.activeIndex - 1 + prev.options.length) % prev.options.length } : null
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
    const trimmed = text.replace(/[⁨⁩​-‏‪-‮﻿]/g, '').trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCapture({
        raw: trimmed,
        meta: {
          contextHint: effectiveContext ?? undefined,
          mentions: extractMentionHandles(trimmed),
        },
      });
      setText('');
      setManualContext(null);
      setAutoSources([]);
      setContextConflict(null);
      setAutocomplete(null);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    } catch {
      // Parent handles error display; text stays so the user can retry.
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
      {/* ── Context pills ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-100 px-3 pt-2.5 pb-2 md:px-4 md:pt-3 md:pb-2.5">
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
          <span className="ml-0.5 hidden text-[10px] italic text-stone-400 md:inline" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            set by {autoSources.map(s => s.type === 'person' ? `@${s.label}` : `/${s.label}`).join(', ')}
          </span>
        )}
        {contextConflict && (
          <span className="ml-0.5 text-[10px] font-medium text-amber-500" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
            {contextConflict}
          </span>
        )}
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
            setTimeout(() => setAutocomplete(null), 150);
          }}
          placeholder="Log a spend, income, or promise. Use @people or /envelopes."
          rows={2}
          className="w-full resize-none bg-transparent px-3 pt-2.5 pb-2 text-[13px] leading-relaxed text-stone-800 outline-none placeholder:text-[12px] placeholder:text-stone-400 md:px-4 md:pt-3 md:pb-2 md:text-sm md:placeholder:text-sm"
          style={{ fontFamily: 'Inter, ui-sans-serif', minHeight: '60px', maxHeight: '220px' }}
        />

        <AnimatePresence>
          {autocomplete && (
            <AutocompleteDropdown
              type={autocomplete.type}
              options={autocomplete.options}
              activeIndex={autocomplete.activeIndex}
              onSelect={applyOption}
              emptyCommandLabel="No envelopes in the current cycle yet."
            />
          )}
        </AnimatePresence>
      </div>

      {/* ── Submit row ────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {text.trim().length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.12 }}
            className="flex items-center justify-end overflow-hidden px-3 pt-1 pb-3 md:px-4"
          >
            <button
              onClick={submit}
              disabled={submitting}
              className="px-3.5 py-1.5 bg-[#EA580C] text-white text-xs font-bold rounded-md hover:bg-orange-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ fontFamily: 'Inter, ui-sans-serif' }}
            >
              {submitting ? 'Logging…' : 'Capture'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
