import { memo } from 'react';
import { Flame } from 'lucide-react';
import type { SpiceLevel } from '../lib/model';
import { SPICE_SCALE } from '../lib/model';

interface SpiceBadgeProps {
  level: SpiceLevel | null;
  size?: number;
  showLabel?: boolean;
  className?: string;
}

/**
 * Spice flame scale — romance reads as heat, not hearts.
 * The label is on hover/focus; the flames are always present.
 */
function SpiceBadge({ level, size = 16, showLabel = false, className = '' }: SpiceBadgeProps) {
  if (level == null) return null;
  const info = SPICE_SCALE[level];
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span
        role="img"
        aria-label={`Spice level ${level} of 5 — ${info.label}`}
        title={`Spice ${level}/5 — ${info.label}: ${info.description}`}
        className="inline-flex items-center gap-0.5"
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <Flame
            key={i}
            size={size}
            strokeWidth={2}
            className={i <= level ? 'text-flame' : 'text-flame-hollow'}
            fill={i <= level ? 'var(--color-flame)' : 'none'}
            aria-hidden="true"
          />
        ))}
      </span>
      {showLabel ? (
        <span
          className="font-display text-xs font-semibold text-flame"
          title={`${info.label}: ${info.description}`}
        >
          {info.label}
        </span>
      ) : null}
    </span>
  );
}

export default memo(SpiceBadge);
