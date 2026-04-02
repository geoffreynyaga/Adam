import { useState, KeyboardEvent } from 'react';

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [value, setValue] = useState('');

  function handleSend() {
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex items-end gap-2 p-4 border-t border-stone-100 bg-white">
      <textarea
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        rows={1}
        placeholder="Ask ADAM anything..."
        className="flex-1 resize-none text-sm text-stone-800 placeholder-stone-300 bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 outline-none focus:border-[#EA580C] transition-colors"
        style={{ minHeight: 44, maxHeight: 140 }}
      />
      <button
        onClick={handleSend}
        disabled={!value.trim() || disabled}
        className="w-10 h-10 rounded-xl bg-[#EA580C] disabled:bg-stone-200 flex items-center justify-center transition-colors hover:bg-[#C2400A] flex-shrink-0"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      </button>
    </div>
  );
}
