import React from 'react';
import { motion } from 'framer-motion';
import type { MentionOption, CommandOption } from './captureHelpers';

interface DropdownProps {
  type: 'mention' | 'command';
  options: (MentionOption | CommandOption)[];
  activeIndex: number;
  onSelect: (option: MentionOption | CommandOption) => void;
  emptyCommandLabel?: string;
  footerHint?: string;
}

const wrapperCls = 'absolute left-0 right-0 z-50 mt-1 overflow-hidden bg-surface border rounded-lg shadow-lg top-full border-stone-200';
const wrapperAnim = { initial: { opacity: 0, y: -4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -4 }, transition: { duration: 0.1 } };

export function AutocompleteDropdown({
  type,
  options,
  activeIndex,
  onSelect,
  emptyCommandLabel = 'No options available.',
  footerHint,
}: DropdownProps) {
  if (type === 'mention' && options.length === 0) return null;

  if (type === 'command' && options.length === 0) {
    return (
      <motion.div {...wrapperAnim} className={wrapperCls}>
        <div className="px-3 py-2.5 text-xs italic text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
          {emptyCommandLabel}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div {...wrapperAnim} className={wrapperCls}>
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
              style={{ background: opt.color, fontSize: 9, fontFamily: 'Inter, ui-sans-serif', fontWeight: 700 }}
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
            key={opt.slug}
            onMouseDown={e => { e.preventDefault(); onSelect(opt); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
              i === activeIndex ? 'bg-stone-50' : 'hover:bg-stone-50'
            }`}
          >
            <div className="flex-shrink-0 w-2 h-2 rounded-full" style={{ background: opt.color }} />
            <span className="font-mono text-sm text-stone-500">/{opt.slug}</span>
            <span className="ml-1 text-xs text-stone-400" style={{ fontFamily: 'Inter, ui-sans-serif' }}>
              {opt.label}
            </span>
          </button>
        ))}

      {footerHint && (
        <div
          className="border-t border-stone-100 px-3 py-2 text-[11px] italic text-stone-400"
          style={{ fontFamily: 'Inter, ui-sans-serif' }}
        >
          {footerHint}
        </div>
      )}
    </motion.div>
  );
}
