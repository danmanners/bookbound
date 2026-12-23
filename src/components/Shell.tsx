import { lazy, Suspense } from 'react';
import { NavLink } from 'react-router-dom';

const AddBookFAB = lazy(() => import('./AddBookFAB'));
import {
  Home,
  BookOpen,
  Flame,
  Archive,
  BarChart3,
  Settings,
  type LucideIcon
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { useSyncStatus } from '../lib/syncState';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const TABS: Tab[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/discover', label: 'Discover', icon: Flame },
  { to: '/shelves', label: 'Shelves', icon: Archive },
  { to: '/stats', label: 'Stats', icon: BarChart3 }
];

function Brand() {
  return (
    <NavLink to="/" className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-ink/5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-mocha text-cream shadow-card">
        <Flame className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-lg font-semibold text-ink">Bookbound</span>
        <span className="block text-[11px] font-medium tracking-wide text-ink-soft uppercase">
          the cozy book parlor
        </span>
      </span>
    </NavLink>
  );
}

function SyncChip() {
  const { user, configured } = useAuth();
  const syncPhase = useSyncStatus((s) => s.phase);
  if (!configured || !user) return null;
  const map = {
    connecting: { label: 'Syncing…', dot: 'bg-caramel' },
    synced: { label: 'Synced', dot: 'bg-sage' },
    error: { label: 'Sync error', dot: 'bg-danger' },
    local: { label: 'Local', dot: 'bg-ink/30' }
  } as const;
  const { label, dot } = map[syncPhase as keyof typeof map] ?? { label: 'Local', dot: 'bg-ink/30' };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cream px-2.5 py-1 text-[10px] font-semibold text-ink-soft" role="status" aria-live="polite">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}${syncPhase === 'connecting' ? ' animate-pulse' : ''}`} />
      {label}
    </span>
  );
}

function NavLinkItem({ tab }: { tab: Tab }) {
  const Icon = tab.icon;
  return (
    <NavLink
      to={tab.to}
      end={tab.end}
      className={({ isActive }) =>
        [
          'group flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-all',
          isActive ? 'text-mocha' : 'text-ink-soft hover:text-ink hover:bg-ink/5'
        ].join(' ')
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative">
            <Icon
              className={`h-5 w-5 transition-transform ${isActive ? 'scale-110' : 'group-hover:scale-105'}`}
              strokeWidth={isActive ? 2.4 : 2}
            />
            <span
              className={`absolute -bottom-1.5 left-1/2 h-1 w-4 -translate-x-1/2 rounded-full bg-caramel transition-all ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </span>
          <span className="text-[10px] font-semibold tracking-wide">{tab.label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1600px]">
      {/* Desktop sidebar (>= lg) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1.5 overflow-y-auto border-r border-line bg-surface/70 px-4 py-5 backdrop-blur lg:flex">
        <div className="px-1 pb-4">
          <Brand />
        </div>
        <nav className="flex flex-1 flex-col gap-1.5" aria-label="Primary">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all',
                  isActive
                    ? 'bg-mocha text-cream shadow-card'
                    : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <t.icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 2} />
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mb-2 px-1"><SyncChip /></div>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            [
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all',
              isActive ? 'bg-mocha text-cream shadow-card' : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
            ].join(' ')
          }
        >
          <Settings className="h-5 w-5" strokeWidth={2} />
          Settings
        </NavLink>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile) */}
        <header className="sticky top-0 z-20 border-b border-line bg-cream/85 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <Brand />
            <div className="flex items-center gap-2">
              <SyncChip />
              <NavLink
                to="/settings"
                aria-label="Settings"
                className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <Settings className="h-5 w-5" />
              </NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[430px] flex-1 px-4 pt-4 pb-28 lg:max-w-none lg:px-8 lg:pt-6 lg:pb-10">
          {children}
        </main>
        <Suspense fallback={null}>
          <AddBookFAB />
        </Suspense>

        {/* Mobile bottom tab bar */}
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-md lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="mx-auto grid max-w-[430px] grid-cols-5 px-1 pt-1.5 pb-1">
            {TABS.map((t) => (
              <NavLinkItem key={t.to} tab={t} />
            ))}
          </div>
        </nav>
      </div>

    </div>
  );
}
