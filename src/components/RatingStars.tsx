import { memo } from 'react';
import { Star } from 'lucide-react';

interface RatingStarsProps {
  value: number | null;
  onChange?: (v: number) => void;
  size?: number;
  label?: string;
}

/**
 * Interactive (or readonly) 5-star rating. Buttons are 44px targets.
 */
function RatingStars({ value, onChange, size = 18, label = 'Rating' }: RatingStarsProps) {
  return (
    <div
      className="inline-flex items-center gap-0.5"
      role={onChange ? 'radiogroup' : undefined}
      aria-label={`${label}: ${value ?? 0} of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => {
        const filled = value != null && value >= i;
        const inner = (
          <Star
            size={size}
            strokeWidth={1.8}
            fill={filled ? 'var(--color-caramel)' : 'none'}
            stroke={filled ? 'var(--color-caramel)' : 'var(--color-ink-soft)'}
            className={filled ? '' : 'text-ink-soft/50'}
            aria-hidden="true"
          />
        );
        if (!onChange) return <span key={i}>{inner}</span>;
        return (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i} star${i > 1 ? 's' : ''}`}
            onClick={() => onChange(i)}
            className="flex h-11 w-11 items-center justify-center rounded-lg transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export default memo(RatingStars);
