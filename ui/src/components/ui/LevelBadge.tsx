interface LevelBadgeProps {
  level: number;
  className?: string;
}

export function LevelBadge({ level, className = '' }: LevelBadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#EA580C] text-white text-xs font-bold flex-shrink-0 ${className}`}
    >
      {level}
    </span>
  );
}
