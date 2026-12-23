import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/** M2 — full detail sheet: edit fields, stars, spice picker, copies, loans. */
export default function BookDetail() {
  const { id } = useParams();
  return (
    <div className="flex flex-col gap-3">
      <Link to="/library" className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-caramel hover:bg-ink/5">
        <ArrowLeft className="h-4 w-4" /> Library
      </Link>
      <header className="px-1">
        <h1 className="font-display text-2xl font-semibold text-ink">Book detail</h1>
        <p className="mt-1 text-sm text-ink-soft">id: {id}</p>
      </header>
      <p className="rounded-2xl border border-dashed border-line-strong bg-surface/60 px-4 py-8 text-center text-sm text-ink-soft">
        The edit sheet, star rating, and spice picker land in M2.
      </p>
    </div>
  );
}
