import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { animate, motion, useMotionValue } from 'framer-motion';
import { Pencil, BookOpenCheck, Trash2, ChevronLeft, type LucideIcon } from 'lucide-react';
import { useBookbound } from '../store/store';
import { useUI } from '../store/ui';
import type { Book } from '../lib/model';

interface QuickAction {
  id: string;
  label: string;
  icon: LucideIcon;
  className: string;
  run: () => void;
}

const ACTION_WIDTH = 78;

/**
 * Swipeable book row: swipe left past the threshold to reveal quick actions
 * (Edit / progress jump / Delete). Threshold is a flat ~one action width.
 */
export default function SwipeRow({ book, children }: { book: Book; children: ReactNode }) {
  const navigate = useNavigate();
  const openAddBook = useUI((s) => s.openAddBook);
  const deleteBook = useBookbound((s) => s.deleteBook);
  const [open, setOpen] = useState(false);
  const x = useMotionValue(0);
  const dragMovedRef = useRef(false);

  const actions: QuickAction[] = [
    {
      id: 'edit',
      label: 'Edit',
      icon: Pencil,
      className: 'bg-mocha text-cream',
      run: () => openAddBook(book)
    },
    {
      id: 'progress',
      label: 'Pages',
      icon: BookOpenCheck,
      className: 'bg-caramel text-ink',
      // Quick jump to the progress panel (slider + Mark as read).
      run: () => navigate(`/library/${book.id}`)
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: Trash2,
      className: 'bg-danger text-cream',
      run: () => {
        if (window.confirm(`Delete “${book.title}”? This cannot be undone.`)) {
          deleteBook(book.id);
        }
      }
    }
  ];

  const totalWidth = ACTION_WIDTH * actions.length;

  useEffect(() => {
    const controls = animate(x, open ? -totalWidth : 0, {
      type: 'spring',
      stiffness: 480,
      damping: 42
    });
    return () => controls.stop();
  }, [open, x, totalWidth]);

  // Modest, flat threshold — a short swipe past ~half an action width
  // snaps the row open. (The old 30%/15%-of-screen threshold was noticeably
  // hard to reach on real devices.)
  const threshold = () => 32;

  return (
    <div className="relative">
      {/* Action strip — revealed when the row slides left */}
      <div
        aria-hidden={!open}
        className="absolute inset-y-0 right-0 flex overflow-hidden rounded-2xl"
        style={{ width: totalWidth }}
      >
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            tabIndex={open ? 0 : -1}
            aria-label={`${a.label} “${book.title}”`}
            onClick={() => {
              setOpen(false);
              a.run();
            }}
            className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wide transition-opacity ${a.className}`}
            style={{ width: ACTION_WIDTH }}
          >
            <a.icon className="h-5 w-5" strokeWidth={2.2} />
            {a.label}
          </button>
        ))}
      </div>

      <motion.div
        style={{ x }}
        drag="x"
        dragConstraints={{ left: -totalWidth, right: 0 }}
        dragElastic={0}
        dragMomentum={false}
        dragSnapToOrigin={false}
        onDragStart={() => {
          dragMovedRef.current = true;
        }}
        onDragEnd={(_e, info) => {
          const t = threshold();
          if (x.get() < -t || info.offset.x < -t) setOpen(true);
          else setOpen(false);
        }}
        onClickCapture={(e) => {
          // A swipe ends with a click event — swallow it so the row doesn't
          // navigate when the user only swiped.
          if (dragMovedRef.current) {
            e.preventDefault();
            e.stopPropagation();
            dragMovedRef.current = false;
            return;
          }
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
        whileTap={{ cursor: 'grabbing' }}
        className="relative z-10 cursor-grab"
      >
        {children}
        {/* swipe hint — fades out once the row is open */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full text-ink-soft transition-opacity duration-200 ${open ? 'opacity-0' : 'opacity-60'}`}
        >
          <ChevronLeft className="h-4 w-4" />
        </span>
      </motion.div>
    </div>
  );
}
