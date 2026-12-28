import { Ring } from '../ui/Ring';

const SIZES = {
  sm: { box: 'w-12', number: 'text-lg', stroke: 13, label: false },
  md: { box: 'w-[5.75rem] md:w-36', number: 'text-3xl md:text-5xl', stroke: 13, label: true },
  lg: { box: 'w-48', number: 'text-7xl', stroke: 13, label: true },
};

interface LevelRingProps {
  level: number;
  /** Share of the way to the next level, from 0 to 1. */
  value: number;
  size?: keyof typeof SIZES;
}

/** The level in the middle, progress to the next one around it. */
export function LevelRing({ level, value, size = 'md' }: LevelRingProps) {
  const { box, number, stroke, label } = SIZES[size];
  return (
    <div className={`relative shrink-0 ${box}`}>
      <Ring value={value} size={100} stroke={stroke} className="w-full" />
      <p className="absolute inset-0 grid place-content-center text-center">
        <span className={`big-number ${number}`}>{level}</span>
        <span className={label ? 'mt-1 text-xs font-semibold text-[var(--ink-muted)] md:text-sm' : 'sr-only'}>Level</span>
      </p>
    </div>
  );
}
