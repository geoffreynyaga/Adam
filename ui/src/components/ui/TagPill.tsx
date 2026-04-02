interface TagPillProps {
  label: string;
  className?: string;
}

export function TagPill({ label, className = '' }: TagPillProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm text-xs font-medium bg-stone-100 text-stone-500 ${className}`}
    >
      {label}
    </span>
  );
}
