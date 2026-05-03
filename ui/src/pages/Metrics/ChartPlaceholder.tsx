interface ChartPlaceholderProps {
  label: string;
  height?: number;
}

export function ChartPlaceholder({ label, height = 120 }: ChartPlaceholderProps) {
  return (
    <div
      className="bg-white/40 border border-dashed border-ink/20 rounded-lg flex items-center justify-center"
      style={{ height }}
    >
      <p className="text-xs text-mute">{label}</p>
    </div>
  );
}
