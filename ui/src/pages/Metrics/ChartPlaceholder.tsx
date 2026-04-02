interface ChartPlaceholderProps {
  label: string;
  height?: number;
}

export function ChartPlaceholder({ label, height = 120 }: ChartPlaceholderProps) {
  return (
    <div
      className="bg-stone-50 border border-dashed border-stone-300 rounded-lg flex items-center justify-center"
      style={{ height }}
    >
      <p className="text-xs text-stone-400">{label}</p>
    </div>
  );
}
