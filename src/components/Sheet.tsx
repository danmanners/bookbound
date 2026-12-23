import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** grow beyond 88% of viewport height on demand (editable sheets) */
  tall?: boolean;
}

/**
 * Mobile-first bottom sheet. Reduces to inline content on small screens;
 * slides up on larger screens as well. Escape closes; backdrop click closes.
 */
export default function Sheet({ open, onClose, title, children, tall = false }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    // Lock background scroll while open
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-b-0 border-line bg-surface shadow-card lg:max-w-[480px] ${tall ? 'h-[92dvh]' : 'h-auto'}`}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            {title ? (
              <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface px-4 pt-2 pb-3">
                <div className="flex items-center gap-2">
                  <span className="mx-1 h-1 w-10 rounded-full bg-ink/20" aria-hidden="true" />
                </div>
                <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <div className="flex justify-center pt-2">
                <span className="h-1 w-10 rounded-full bg-ink/20" aria-hidden="true" />
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
