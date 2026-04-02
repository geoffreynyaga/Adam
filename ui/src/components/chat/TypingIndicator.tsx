export function TypingIndicator() {
  return (
    <div className="flex items-center gap-3">
      <div className="w-7 h-7 rounded-full bg-[#EA580C]/10 flex items-center justify-center flex-shrink-0">
        <span className="text-[10px] font-bold text-[#EA580C]">A</span>
      </div>
      <div className="flex items-center gap-1 bg-white border border-stone-200 rounded-2xl rounded-tl-sm px-4 py-2.5">
        {[0, 1, 2].map(i => (
          <span
            key={i}
            className="w-1.5 h-1.5 bg-stone-400 rounded-full animate-bounce"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
