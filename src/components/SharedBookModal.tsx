/**
 * SharedBookModal — the "look at a book somebody else's library holds" view.
 *
 * The Library lists shared books inline ("Shared by {ownerLabel} · {role}").
 * Clicking one should open this modal — a read-only peek at the book with a
 * note of whose library it came from — NOT navigate to the owner's library
 * page and make the user click the book a second time. The owner's library
 * is still one tap away (an explicit "Open …'s library" button).
 */
import { Link } from 'react-router-dom';
import { Users, ExternalLink } from 'lucide-react';
import Sheet from './Sheet';
import Cover from './Cover';
import RatingStars from './RatingStars';
import SpiceBadge from './SpiceBadge';
import { BOOK_STATUS_LABEL, type SpiceLevel } from '../lib/model';
import type { SharedBookRow } from '../lib/useSharedBooks';
import { SHARE_ROLE_LABEL } from '../lib/shares';

interface SharedBookModalProps {
  book: SharedBookRow | null;
  onClose: () => void;
}

export default function SharedBookModal({ book, onClose }: SharedBookModalProps) {
  const open = book !== null;

  return (
    <Sheet open={open} onClose={onClose} title={book ? 'Shared book' : undefined}>
      {book ? (
        <div className="flex flex-col gap-4">
          {/* The "whose library" note — always first. */}
          <div className="flex items-start gap-3 rounded-2xl border border-caramel/40 bg-caramel/10 p-3">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-caramel" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-caramel">
                In {book.ownerLabel}&apos;s library
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">
                Shared by {book.ownerLabel} · {SHARE_ROLE_LABEL[book.role]}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            {book.coverImage ? (
              <img
                src={book.coverImage}
                alt={book.title}
                className="h-28 w-[72px] shrink-0 rounded-xl border border-line object-cover shadow-card"
              />
            ) : (
              <Cover spec={book.cover} size={92} label={book.title} />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-caramel">
                {book.genre} · {book.year}
              </p>
              <h2 className="mt-0.5 font-display text-xl font-semibold leading-tight text-ink">{book.title}</h2>
              <p className="mt-0.5 text-sm text-ink-soft">{book.author}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {book.spice != null && <SpiceBadge level={book.spice as SpiceLevel} size={13} showLabel />}
                <RatingStars value={book.rating} size={13} label="Rating" />
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-line bg-surface p-2.5">
              <dt className="font-semibold uppercase tracking-wide text-ink-soft">Status</dt>
              <dd className="mt-0.5 text-sm text-ink">{BOOK_STATUS_LABEL[book.status]}</dd>
            </div>
            {book.pages > 0 ? (
              <div className="rounded-xl border border-line bg-surface p-2.5">
                <dt className="font-semibold uppercase tracking-wide text-ink-soft">Pages</dt>
                <dd className="mt-0.5 text-sm text-ink">{book.pages}</dd>
              </div>
            ) : null}
          </dl>

          {book.tropes.length > 0 && (
            <section aria-label="Tropes" className="flex flex-wrap gap-1.5">
              {book.tropes.map((t) => (
                <span key={t} className="rounded-full bg-caramel/15 px-3 py-1 text-xs font-semibold text-caramel">{t}</span>
              ))}
            </section>
          )}

          {book.contentWarnings.length > 0 && (
            <section aria-label="Content warnings" className="flex flex-wrap gap-1.5">
              {book.contentWarnings.map((w) => (
                <span key={w} className="rounded-full bg-plum/15 px-3 py-1 text-xs font-semibold text-plum">⚠ {w}</span>
              ))}
            </section>
          )}

          {book.review && (
            <blockquote className="rounded-xl border border-line bg-raised/70 p-3 text-sm leading-relaxed text-ink italic">
              “{book.review}”
            </blockquote>
          )}

          <div className="flex flex-col gap-2">
            <Link
              to={`/shared/${book.ownerId}`}
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha px-4 text-sm font-semibold text-cream transition-colors hover:bg-mocha/90"
            >
              <ExternalLink className="h-4 w-4" />
              Open {book.ownerLabel}&apos;s library
            </Link>
            <p className="text-center text-[11px] text-ink-soft">
              The owner&apos;s library holds the copies — checkout and edits live there.
            </p>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
