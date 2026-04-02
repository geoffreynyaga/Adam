import { DUMMY_AI_SUGGESTION } from '@/data/dummy';

export function AISuggestionCard() {
  const s = DUMMY_AI_SUGGESTION;

  return (
    <div className="relative bg-white border border-stone-200 rounded-lg p-5 overflow-hidden">
      <div>
        {/* Label */}
        <p
          className="text-[10px] font-semibold uppercase tracking-widest text-[#EA580C] mb-2"
          style={{ fontFamily: 'Syne, ui-sans-serif' }}
        >
          ADAM says
        </p>

        {/* Main message — Fraunces serif, feels personal */}
        <p
          className="text-stone-900 leading-snug text-base"
          style={{ fontFamily: 'Fraunces, ui-serif', fontWeight: 400 }}
        >
          {s.message}
        </p>

        {/* Task ref — Caveat annotation style */}
        {s.taskTitle && (
          <div className="flex items-center gap-2 mt-3">
            <span className="w-3.5 h-[1.5px] bg-stone-300 inline-block" />
            <p
              className="text-sm text-stone-400"
              style={{ fontFamily: 'Caveat, cursive' }}
            >
              {s.taskTitle}
            </p>
          </div>
        )}
      </div>

      {/* Faint decorative mark — top-right */}
      <span
        className="absolute top-4 right-5 text-[#EA580C]/10 select-none pointer-events-none"
        style={{ fontFamily: 'Fraunces, ui-serif', fontSize: '4rem', lineHeight: 1 }}
        aria-hidden
      >
        &#8220;
      </span>
    </div>
  );
}
