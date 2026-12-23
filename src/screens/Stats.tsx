import { useMemo } from 'react';
import { Flame, Library, History, BarChart3, Target, Sparkles } from 'lucide-react';
import { useBookbound } from '../store/store';
import {
  readsPerMonth,
  genreMix,
  ratingHistogram,
  tropeCounts,
  spiceDistribution,
  readingStreak,
  goalProgress,
  averageRating,
  romanceCount
} from '../lib/stats';
import SpiceBadge from '../components/SpiceBadge';

/* ---------- small SVG components ---------- */

function BarChartMonths({ data }: { data: Array<{ month: string; count: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const W = 300;
  const H = 96;
  const barW = (W / data.length) * 0.55;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" role="img" aria-label="Reads per month">
        {data.map((d, i) => {
          const x = (W / data.length) * i + (W / data.length - barW) / 2;
          const h = (d.count / max) * H;
          return (
            <g key={d.month}>
              <rect x={x} y={H - h} width={barW} height={h} rx={5} fill="var(--color-caramel)" />
              <text x={x + barW / 2} y={H + 12} textAnchor="middle" fontSize={9} fill="var(--color-ink-soft)" fontFamily="Inter, sans-serif">
                {d.month.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-center text-[11px] font-medium text-ink-soft">Books finished, last 6 months</p>
    </div>
  );
}

function DonutMix({ data }: { data: Array<{ genre: string; count: number }> }) {
  const total = data.reduce((sum, d) => sum + d.count, 0) || 1;
  const palette = ['#7c4a2d', '#9c5e2d', '#5f7355', '#7d4b62', '#5b7d8a', '#cf5f2e', '#6d7f5e'];
  // start angle of each slice — pure O(n²) precompute, valid for small n
  const startAngles = data.map(
    (_, i) => (data.slice(0, i).reduce((s, d) => s + d.count, 0) / total) * 2 * Math.PI - Math.PI / 2
  );
  const slices = data.map((d, i) => {
    const share = d.count / total;
    const start = startAngles[i];
    const end = i + 1 < data.length ? startAngles[i + 1] : Math.PI * 1.5;
    const arc = (a: number): [number, number] => [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)];
    const [x1, y1] = arc(start);
    const [x2, y2] = arc(end);
    const large = share > 0.5 ? 1 : 0;
    return {
      d: `M 50 50 L ${x1} ${y1} A 38 38 0 ${large} 1 ${x2} ${y2} Z`,
      fill: palette[i % palette.length],
      genre: d.genre,
      count: d.count,
      share
    };
  });
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0" role="img" aria-label="Genre mix">
        <circle cx="50" cy="50" r="44" fill="none" stroke="var(--color-line)" strokeWidth="10" />
        {slices.map((slice) => (
          <path key={slice.genre} d={slice.d} fill={slice.fill} className="transition-opacity hover:opacity-80">
            <title>{`${slice.genre}: ${slice.count} (${Math.round(slice.share * 100)}%)`}</title>
          </path>
        ))}
        <text x="50" y="46" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--color-ink)" fontFamily="'Fraunces Variable', Georgia, serif">
          {total}
        </text>
        <text x="50" y="62" textAnchor="middle" fontSize="8" fill="var(--color-ink-soft)" fontFamily="Inter, sans-serif">
          books
        </text>
      </svg>
      <ul className="flex min-w-0 flex-col gap-1.5 text-xs">
        {slices.slice(0, 4).map((slice) => (
          <li key={slice.genre} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: slice.fill }} aria-hidden="true" />
            <span className="truncate text-ink">{slice.genre}</span>
            <span className="ml-auto font-semibold text-ink-soft">{slice.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Histogram({ data }: { data: Array<{ rating: number; count: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-24 items-end justify-between gap-2" role="img" aria-label="Rating distribution">
      {data.map((d) => (
        <div key={d.rating} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-semibold text-ink-soft">{d.count || ''}</span>
          <div
            className="w-full rounded-t-md bg-caramel transition-all"
            style={{ height: `${Math.max(4, (d.count / max) * 56)}px` }}
          />
          <span className="text-[10px] font-medium text-ink-soft">{d.rating}★</span>
        </div>
      ))}
    </div>
  );
}

function SpiceMeter({ data }: { data: Array<{ level: number; count: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex h-16 items-end justify-between gap-2" role="img" aria-label="Spice distribution">
      {data.map((d) => (
        <div key={d.level} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-semibold text-ink-soft">{d.count || ''}</span>
          <div className="w-full rounded-t-md bg-flame transition-all" style={{ height: `${Math.max(4, (d.count / max) * 40)}px` }} />
          <SpiceBadge level={d.level as 1 | 2 | 3 | 4 | 5} size={10} />
        </div>
      ))}
    </div>
  );
}

function TropeBars({ data }: { data: Array<{ trope: string; count: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="flex flex-col gap-2">
      {data.slice(0, 6).map((d) => (
        <li key={d.trope} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-xs font-medium text-ink">{d.trope}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
            <span className="block h-full rounded-full bg-plum" style={{ width: `${(d.count / max) * 100}%` }} />
          </span>
          <span className="w-7 shrink-0 text-right text-xs font-semibold text-ink-soft">{d.count}</span>
        </li>
      ))}
      {data.length === 0 && <li className="text-xs text-ink-soft">No tropes recorded yet.</li>}
    </ul>
  );
}

function GoalRing({ value, label, caption }: { value: number; label: string; caption: string }) {
  const pct = Math.max(0, Math.min(1, value));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 76 76" className="h-16 w-16" role="img" aria-label={`${label}: ${Math.round(pct * 100)}%`}>
        <circle cx="38" cy="38" r={radius} fill="none" stroke="var(--color-line)" strokeWidth="8" />
        <circle
          cx="38" cy="38" r={radius} fill="none"
          stroke="var(--color-caramel)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          transform="rotate(-90 38 38)"
          className="transition-all duration-700"
        />
        <text x="38" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--color-ink)" fontFamily="'Fraunces Variable', Georgia, serif">
          {Math.round(pct * 100)}%
        </text>
      </svg>
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">{label}</p>
        <p className="mt-0.5 text-sm text-ink">{caption}</p>
      </div>
    </div>
  );
}

/* ---------- screen ---------- */

export default function Stats() {
  const books = useBookbound((s) => s.books);
  const settings = useBookbound((s) => s.settings);

  const sixMonths = useMemo(() => readsPerMonth(books, 6), [books]);
  const genre = useMemo(() => genreMix(books), [books]);
  const rating = useMemo(() => ratingHistogram(books), [books]);
  const tropes = useMemo(() => tropeCounts(books), [books]);
  const spice = useMemo(() => spiceDistribution(books), [books]);
  const streak = useMemo(() => readingStreak(books), [books]);
  const goals = useMemo(() => goalProgress(books, settings), [books, settings]);
  const avgRating = useMemo(() => averageRating(books), [books]);
  const romance = useMemo(() => romanceCount(books), [books]);
  const finishedCount = useMemo(() => books.filter((b) => b.status === 'read' || b.status === 'reread').length, [books]);

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Cross-cutting</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Stats</h1>
      </header>

      {/* hero streak + totals */}
      <section className="grid grid-cols-3 gap-3" aria-label="Overview">
        <div className="rounded-2xl border border-line bg-surface p-3 text-center">
          <History className="mx-auto h-5 w-5 text-caramel" />
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink">{streak}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">day streak</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3 text-center">
          <Library className="mx-auto h-5 w-5 text-sage" />
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink">{finishedCount}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">finished</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3 text-center">
          <Flame className="mx-auto h-5 w-5 text-flame" />
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink">{romance}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">romance</p>
        </div>
      </section>

      {/* goal rings */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="Goals">
        <div className="rounded-2xl border border-line bg-surface p-3">
          <GoalRing value={goals.goalBooks > 0 ? goals.books / goals.goalBooks : 0} label="Books" caption={`${goals.books} / ${goals.goalBooks} this month`} />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3">
          <GoalRing value={goals.goalPages > 0 ? goals.pages / goals.goalPages : 0} label="Pages" caption={`${goals.pages} / ${goals.goalPages} this month`} />
        </div>
      </section>

      {/* reads per month */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-ink">
          <BarChart3 className="h-4 w-4 text-caramel" /> Reads per month
        </h2>
        <BarChartMonths data={sixMonths} />
      </section>

      {/* genre + rating */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-ink">
            <Sparkles className="h-4 w-4 text-plum" /> Genre mix
          </h2>
          <DonutMix data={genre} />
        </section>
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-ink">
            <Target className="h-4 w-4 text-sage" /> Ratings
          </h2>
          <Histogram data={rating} />
          <p className="mt-2 text-center text-[11px] text-ink-soft">
            {avgRating != null ? `Average ${avgRating.toFixed(1)} ★` : 'No ratings yet'} · {finishedCount} finished
          </p>
        </section>
      </div>

      {/* spice + tropes */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-ink">
          <Flame className="h-4 w-4 text-flame" /> Spice distribution
        </h2>
        {romance === 0 ? (
          <p className="text-sm text-ink-soft">No spice-rated books yet. Add a romance title to see its flame.</p>
        ) : (
          <>
            <SpiceMeter data={spice} />
            <p className="mt-2 text-center text-[11px] text-ink-soft">{romance} romance title{romance > 1 ? 's' : ''} in the library</p>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-2 flex items-center gap-2 font-display text-base font-semibold text-ink">
          <Target className="h-4 w-4 text-caramel" /> Top tropes
        </h2>
        <TropeBars data={tropes} />
      </section>
    </div>
  );
}
