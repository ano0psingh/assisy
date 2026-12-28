interface RingProps {
  /** Filled share, from 0 to 1. */
  value: number;
  /** Drawing size in pixels. The ring scales to its container. */
  size: number;
  stroke: number;
  className?: string;
}

/** A round-capped progress ring. Decorative: the caller states the value in text. */
export function Ring({ value, size, stroke, className = '' }: RingProps) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const share = Math.max(0, Math.min(1, value));

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={`progress-ring ${className}`} aria-hidden="true">
      <circle className="ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
      {/* A zero-length round-capped stroke still draws a dot, so hide it. */}
      <circle
        className="ring-value"
        cx={size / 2}
        cy={size / 2}
        r={radius}
        strokeWidth={stroke}
        strokeDasharray={length}
        strokeDashoffset={length * (1 - share)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        opacity={share > 0 ? 1 : 0}
      />
    </svg>
  );
}
