import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { Flame, RotateCcw, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useBookbound } from '../store/store';
import { useAuth } from '../lib/authContext';
import type { DiscoverCard } from '../lib/model';
import { SPICE_LEVELS } from '../lib/model';
import SpiceBadge from '../components/SpiceBadge';
import RatingStars from '../components/RatingStars';
import EmptyState from '../components/EmptyState';

const SWIPE_THRESHOLD = 90;

export default function Discover() {
  const pool = useBookbound((s) => s.discoverPool);
  const dismissed = useBookbound((s) => s.dismissed);
  const books = useBookbound((s) => s.books);
  const dismissCard = useBookbound((s) => s.dismissCard);
  const addBookFromDiscover = useBookbound((s) => s.addBookFromDiscover);
  const resetDiscoverPool = useBookbound((s) => s.resetDiscoverPool);
  const { user } = useAuth();

  const [maxSpice, setMaxSpice] = useState<number | null>(null); // null = any

  const deck = useMemo(() => {
    return pool.filter((c) => !dismissed.includes(c.id)).filter((c) => !maxSpice || c.spice <= maxSpice);
  }, [pool, dismissed, maxSpice]);

  // Top card = first in deck
  const top = deck[0] ?? null;

  // Pairing panel: library books sharing >= 2 tropes with the top card, ranked by overlap
  const pairings = useMemo(() => {
    if (!top) return [];
    const scored = books
      .map((b) => {
        const shared = b.tropes.filter((t) => top.tropes.includes(t));
        return { book: b, shared, overlap: shared.length };
      })
      .filter((x) => x.overlap >= 2)
      .sort((a, b) => b.overlap - a.overlap || (b.book.rating ?? 0) - (a.book.rating ?? 0));
    return scored;
  }, [books, top]);

  const controls = useAnimationControls();

  const onDragEnd = useCallback(
    async (_: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number } }) => {
      if (!top) return;
      if (info.offset.x >= SWIPE_THRESHOLD) {
        await controls.start({ x: 400, opacity: 0, transition: { duration: 0.25 } });
        const newBookId = addBookFromDiscover(top.id);
        void newBookId; // added to the library (status: want)
        controls.set({ x: 0, opacity: 1, rotate: 0 });
      } else if (info.offset.x <= -SWIPE_THRESHOLD) {
        await controls.start({ x: -400, opacity: 0, transition: { duration: 0.25 } });
        dismissCard(top.id);
        controls.set({ x: 0, opacity: 1, rotate: 0 });
      } else {
        controls.start({ x: 0, rotate: 0, transition: { type: 'spring', stiffness: 400, damping: 30 } });
      }
    },
    [controls, top, addBookFromDiscover, dismissCard]
  );

  // Keyboard navigation
  useKeyboardShortcuts(top, onDragEnd);

  const handleButton = useCallback(
    async (dir: 'right' | 'left') => {
      if (!top) return;
      if (dir === 'right') {
        await controls.start({ x: 400, opacity: 0, transition: { duration: 0.25 } });
        const newBookId = addBookFromDiscover(top.id);
        void newBookId; // added to the library (status: want)
        controls.set({ x: 0, opacity: 1, rotate: 0 });
      } else {
        await controls.start({ x: -400, opacity: 0, transition: { duration: 0.25 } });
        dismissCard(top.id);
        controls.set({ x: 0, opacity: 1, rotate: 0 });
      }
    },
    [controls, top, addBookFromDiscover, dismissCard]
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between px-1 pt-1">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Pillar B</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Discover</h1>
        </div>
        {!user && (
          <button
            type="button"
            onClick={resetDiscoverPool}
            title="Reset the discovery pool"
            aria-label="Reset the discovery pool"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink-soft hover:text-ink hover:border-caramel"
          >
            <RotateCcw className="h-4.5 w-4.5" />
          </button>
        )}
      </header>

      {/* spice filter */}
      <div role="group" aria-label="Max spice" className="flex items-center gap-1.5 overflow-x-auto px-1">
        <span className="shrink-0 text-[11px] font-semibold tracking-wide text-ink-soft uppercase">Max spice</span>
        <ChipButton active={maxSpice === null} onClick={() => setMaxSpice(null)}>Any</ChipButton>
        {SPICE_LEVELS.map((lvl) => (
          <ChipButton key={lvl} active={maxSpice === lvl} onClick={() => setMaxSpice(maxSpice === lvl ? null : lvl)}>
            <Flame className="h-3 w-3" fill={maxSpice === lvl ? 'currentColor' : 'none'} />
            {lvl}
          </ChipButton>
        ))}
      </div>

      {top ? (
        <>
          {/* deck */}
          <div className="relative mx-auto w-full max-w-[340px]">
            {deck.slice(1, 3).map((card, i) => (
              <div
                key={card.id}
                aria-hidden="true"
                className="absolute inset-x-0 top-2 rounded-3xl border border-line bg-surface shadow-card"
                style={{ transform: `translateY(${(i + 1) * 12}px) scale(${1 - (i + 1) * 0.04})`, opacity: 0.6 - i * 0.2, zIndex: 1 }}
              />
            ))}

            <motion.article
              key={top.id}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.7}
              onDragEnd={onDragEnd}
              animate={controls}
              whileTap={{ cursor: 'grabbing' }}
              className="relative z-10 flex h-[26rem] cursor-grab touch-none select-none flex-col overflow-hidden rounded-3xl border border-line bg-raised shadow-card"
              role="group"
              aria-label={`Discovery card: ${top.title} by ${top.author}`}
            >
              {/* spice header */}
              <div className="flex items-center justify-between bg-mocha/10 px-4 py-2">
                <SpiceBadge level={top.spice} size={14} showLabel />
                <span className="text-xs font-semibold text-ink-soft">{top.year}</span>
              </div>

              {/* card body */}
              <div className="flex flex-1 flex-col gap-3 p-5">
                <h2 className="font-display text-2xl font-semibold leading-tight text-ink">{top.title}</h2>
                <p className="text-sm font-medium text-ink-soft">{top.author}</p>

                <div className="flex flex-wrap gap-1.5">
                  {top.tropes.map((t) => (
                    <span key={t} className="rounded-full bg-caramel/15 px-2.5 py-1 text-[11px] font-semibold text-caramel">
                      {t}
                    </span>
                  ))}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface/70 p-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Avg rating</p>
                    <div className="mt-0.5">
                      <RatingStars value={Math.round(top.ratingAvg)} size={16} label="Avg rating" />
                    </div>
                  </div>
                  <span className="font-display text-2xl font-semibold text-ink">{top.ratingAvg.toFixed(1)}</span>
                </div>
              </div>

              {/* swipe hint stamps */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 right-4 rotate-12 rounded-lg border-2 border-sage px-3 py-1 text-lg font-black tracking-wider text-sage"
                style={{ opacity: 0.25 }}
              >
                WANT
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 left-4 -rotate-12 rounded-lg border-2 border-danger px-3 py-1 text-lg font-black tracking-wider text-danger"
                style={{ opacity: 0.25 }}
              >
                PASS
              </div>
            </motion.article>
          </div>

          {/* swipe buttons */}
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => void handleButton('left')}
              aria-label="Pass this card"
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-danger/40 bg-surface text-danger transition-transform hover:scale-110 hover:bg-danger/10"
            >
              <ChevronLeft className="h-7 w-7" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => void handleButton('right')}
              aria-label="Add this card to my library"
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-sage/40 bg-surface text-sage transition-transform hover:scale-110 hover:bg-sage/10"
            >
              <ChevronRight className="h-7 w-7" strokeWidth={2.4} />
            </button>
          </div>

          <p className="text-center text-[11px] text-ink-soft">
            Swipe right to want it · swipe left to pass · keyboard ← →
          </p>

          {/* pairing panel */}
          <section aria-label="Pairs with your library" className="rounded-3xl border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <Sparkles className="h-4 w-4 text-caramel" /> Pairs with your library
            </h2>
            {pairings.length === 0 ? (
              <p className="mt-2 text-xs text-ink-soft">
                No library books share 2+ tropes with “{top.title}” yet. Swipe right to add it — then see what pairs with it.
              </p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-line">
                {pairings.slice(0, 3).map(({ book, shared, overlap }) => (
                  <li key={book.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{book.title}</p>
                      <p className="truncate text-xs text-ink-soft">
                        {overlap} shared trope{overlap > 1 ? 's' : ''}: {shared.join(', ')} · you rated {book.rating ?? '—'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <EmptyState
          icon={Flame}
          title={pool.length === 0 ? (user ? 'No cards yet' : 'The deck is empty') : 'Nothing matches the spice filter'}
          description={
            maxSpice
              ? 'Every remaining card is spicier than the current max. Raise the spice ceiling or reset the pool.'
              : user
                ? 'No discovery cards in your account — the demo deck is for guest visitors. Add books by ISBN and keep adding them.'
                : 'Swipe cards off the deck to keep the queue moving.'
          }
          action={
            !user ? (
              <button type="button" onClick={resetDiscoverPool} className="inline-flex h-11 items-center gap-2 rounded-xl bg-mocha px-5 text-sm font-semibold text-cream">
                <RotateCcw className="h-4 w-4" /> Reset the pool
              </button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}

/* ---- small pieces ---- */

function ChipButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-all ${
        active ? 'border-flame bg-flame/15 text-flame shadow-sm' : 'border-line bg-surface text-ink-soft hover:bg-ink/5'
      }`}
    >
      {children}
    </button>
  );
}

function useKeyboardShortcuts(
  top: DiscoverCard | null,
  onDragEnd: (e: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number } }) => void
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!top) return;
      if (e.key === 'ArrowRight') {
        onDragEnd(e as never, { offset: { x: SWIPE_THRESHOLD + 1 } });
      } else if (e.key === 'ArrowLeft') {
        onDragEnd(e as never, { offset: { x: -SWIPE_THRESHOLD - 1 } });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [top, onDragEnd]);
}
