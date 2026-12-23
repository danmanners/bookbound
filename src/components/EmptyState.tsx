import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  hint?: string;
}

export default function EmptyState({ icon: Icon, title, description, action, hint }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-raised text-caramel shadow-card">
        <Icon className="h-7 w-7" strokeWidth={2} />
      </span>
      <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
      <p className="max-w-xs text-sm leading-relaxed text-ink-soft">{description}</p>
      {action ? <div className="mt-1">{action}</div> : null}
      {hint ? <p className="text-xs font-medium text-caramel/90">{hint}</p> : null}
    </div>
  );
}
