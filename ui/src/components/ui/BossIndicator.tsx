interface BossIndicatorProps {
  className?: string;
}

export function BossIndicator({ className = '' }: BossIndicatorProps) {
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full bg-[#DC2626] flex-shrink-0 ${className}`}
      title="Boss task"
    />
  );
}
