import { memo } from 'react';
import type { CoverSpec } from '../lib/model';

/**
 * Generated SVG cover — no images to fetch, works offline, looks designed.
 * Palette → warm hand-tuned duos; ornaments are simple geometric motifs.
 */
const THEMES: Record<string, { bg: string; fg: string; accent: string }> = {
  coal: { bg: '#2b2926', fg: '#efe6d4', accent: '#d8a25a' },
  forest: { bg: '#31463a', fg: '#f2ecd9', accent: '#c9d4a5' },
  wine: { bg: '#4a2530', fg: '#f6e6d6', accent: '#e3a37f' },
  sunset: { bg: '#53302a', fg: '#fbe8c9', accent: '#ffb066' },
  ocean: { bg: '#22384a', fg: '#e7efe0', accent: '#8fc1b5' },
  plum: { bg: '#3d2742', fg: '#f3e6ee', accent: '#d6a1c0' },
  amber: { bg: '#5a3a21', fg: '#fbf1d7', accent: '#ffd876' },
  sage: { bg: '#3a4a38', fg: '#eef2df', accent: '#d3e3a7' }
};

interface CoverProps {
  spec: CoverSpec;
  size?: number; // px height basis (width is proportional)
  label?: string;
  /** Compressed data URL (≤ ~128KB) — when present, shows the real cover
   * instead of the generated SVG with initials. */
  image?: string | null;
}

function ornament(kind: CoverSpec['ornament'], fg: string, w: number, h: number) {
  switch (kind) {
    case 'wave':
      return (
        <path d={`M0 ${h * 0.72} Q${w * 0.25} ${h * 0.58} ${w * 0.5} ${h * 0.72} T${w} ${h * 0.72}`} fill="none" stroke={fg} strokeWidth={3} opacity={0.5} />
      );
    case 'leaf':
      return <circle cx={w * 0.5} cy={h * 0.68} r={w * 0.3} fill="none" stroke={fg} strokeWidth={2.5} opacity={0.5} />;
    case 'star':
      return (
        <path
          d={`M${w * 0.5} ${h * 0.52} L${w * 0.56} ${h * 0.66} L${w * 0.72} ${h * 0.66} L${w * 0.58} ${h * 0.75} L${w * 0.64} ${h * 0.9} L${w * 0.5} ${h * 0.81} L${w * 0.36} ${h * 0.9} L${w * 0.42} ${h * 0.75} L${w * 0.28} ${h * 0.66} L${w * 0.44} ${h * 0.66} Z`}
          fill={fg}
          opacity={0.45}
        />
      );
    case 'dots':
      return (
        <g fill={fg} opacity={0.4}>
          <circle cx={w * 0.3} cy={h * 0.72} r={w * 0.04} />
          <circle cx={w * 0.5} cy={h * 0.78} r={w * 0.05} />
          <circle cx={w * 0.7} cy={h * 0.72} r={w * 0.04} />
        </g>
      );
    case 'band':
      return <rect x={0} y={h * 0.7} width={w} height={h * 0.28} fill={fg} opacity={0.16} />;
    case 'ring':
      return <circle cx={w * 0.5} cy={h * 0.8} r={w * 0.34} fill="none" stroke={fg} strokeWidth={2.5} opacity={0.45} />;
  }
}

function Cover({ spec, size = 96, label, image }: CoverProps) {
  const t = THEMES[spec.palette] ?? THEMES.forest;
  const width = Math.round(size * 0.72);
  const height = size;
  if (image) {
    return (
      <figure
        role="img"
        aria-label={label ? `Cover: ${label}` : 'Book cover'}
        className="shrink-0 overflow-hidden rounded-xl shadow-card"
        style={{ width, height }}
      >
        <img src={image} alt={label ?? 'Book cover'} className="h-full w-full object-cover" />
      </figure>
    );
  }
  return (
    <figure
      role="img"
      aria-label={label ? `Cover: ${label}` : 'Book cover'}
      className="shrink-0 overflow-hidden rounded-xl shadow-card"
      style={{ width, height }}
    >
      <svg viewBox="0 0 72 100" width={width} height={height}>
        <rect width="72" height="100" fill={t.bg} />
        <rect width="72" height="100" fill={`url(#sheen)`} opacity={0.05} />
        {ornament(spec.ornament, t.fg, 72, 100)}
        <text
          x="36"
          y="47"
          textAnchor="middle"
          fill={t.fg}
          fontFamily="'Fraunces Variable', Georgia, serif"
          fontWeight={700}
          fontSize={spec.initials.length > 1 ? 26 : 34}
          letterSpacing="1"
        >
          {spec.initials.toUpperCase()}
        </text>
        <rect x="0" y="0" width="72" height="100" fill="none" stroke={t.fg} strokeOpacity={0.18} strokeWidth={2} rx={6} />
      </svg>
    </figure>
  );
}

export default memo(Cover);
