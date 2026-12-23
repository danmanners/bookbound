/**
 * Sign-in / create-account screen (M8). Sign-in is opt-in: the app works
 * fully local without it. Firebase signs the user out when the config is
 * absent — the screen explains why instead of failing cryptically.
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, UserPlus, ArrowLeft } from 'lucide-react';
import { useAuth } from '../lib/authContext';

export default function AuthScreen() {
  const { user, loading, configured, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialMode: 'signin' | 'signup' = params.get('mode') === 'create' ? 'signup' : 'signin';
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="flex flex-col gap-4">
        <header className="px-1 pt-1">
          <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Account</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Sign in</h1>
        </header>
        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-semibold text-ink">Sign-in is not available in this build</p>
          <p className="mt-2 text-sm text-ink-soft">
            Firebase is not configured. Set the <code className="rounded bg-cream px-1 py-0.5 text-xs">VITE_FIREBASE_*</code> env vars
            (see <code className="rounded bg-cream px-1 py-0.5 text-xs">.env.example</code>) and rebuild — your library stays
            fully functional locally either way.
          </p>
        </section>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream"
        >
          <ArrowLeft className="h-4 w-4" /> Back to my library
        </button>
      </div>
    );
  }

  if (user) {
    return (
      <div className="flex flex-col gap-4">
        <header className="px-1 pt-1">
          <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Account</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Signed in</h1>
        </header>
        <section className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-semibold text-ink">{user.email ?? user.uid}</p>
          <p className="mt-2 text-xs text-ink-soft">
            Your library is syncing to Firestore. Sign out in Settings when you&apos;re done on this device.
          </p>
        </section>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream"
        >
          Back to my library
        </button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = mode === 'signin' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
      if (!result.ok) setError(result.error ?? 'Something went wrong.');
      // On success the auth state changes and this screen renders "signed in".
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Account</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Sign in to sync your library across devices — it stays on this device otherwise.
        </p>
      </header>

      <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="text-xs">
          <span className="mb-1 block font-semibold text-ink-soft">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
          />
        </label>
        <label className="text-xs">
          <span className="mb-1 block font-semibold text-ink-soft">Password</span>
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream disabled:opacity-60"
        >
          {mode === 'signin' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {busy ? (mode === 'signin' ? 'Signing in…' : 'Creating…') : (mode === 'signin' ? 'Sign in' : 'Create account')}
        </button>

        <button
          type="button"
          onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); }}
          className="text-center text-xs font-medium text-ink-soft underline-offset-2 hover:underline"
        >
          {mode === 'signin' ? 'No account yet? Create one' : 'Already have one? Sign in'}
        </button>
      </form>

      <p className="px-1 text-center text-xs text-ink-soft">
        Stay local instead — you can{' '}
        <Link to="/" className="font-semibold text-caramel underline-offset-2 hover:underline">
          use the app without signing in
        </Link>
        .
      </p>
    </div>
  );
}
