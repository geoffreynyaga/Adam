interface ProgressBarProps {
  value: number; // 0–100
  className?: string;
}

export function ProgressBar({ value, className = '' }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className={`h-[3px] w-full bg-stone-200 rounded-full overflow-hidden ${className}`}>
      <div
        className="h-full bg-stone-400 rounded-full transition-all"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
