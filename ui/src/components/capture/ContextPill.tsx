import React from 'react';

export function ContextPill({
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
