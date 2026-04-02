import { RelationshipStrength } from '@/types';

interface RelationshipStrengthBarProps {
  score: number;
  strength: RelationshipStrength;
}

const strengthColors: Record<RelationshipStrength, string> = {
  green: 'bg-green-500',
  amber: 'bg-amber-400',
  red: 'bg-red-500',
};

export function RelationshipStrengthBar({ score, strength }: RelationshipStrengthBarProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-[3px] bg-stone-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${strengthColors[strength]}`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs text-stone-400 w-8 text-right">{score}</span>
    </div>
  );
}
