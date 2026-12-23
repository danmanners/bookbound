/**
 * AuthProvider (M8) — wraps the app, owns the Firebase auth session.
 * Thin: the context + hook live in authContext.ts so this file exports a
 * single component (react-refresh clean).
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { getFirebaseBundle, isFirebaseConfigured } from './firebase';
import { AuthContext, type SignInResult } from './authContext';
import { useBookbound } from '../store/store';

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return 'Wrong email or password.';
    case 'auth/email-already-in-use':
      return 'An account already exists for this email — try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak — use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts — wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error — check your connection and try again.';
    case 'auth/app-check-token-error':
      return 'App Check is blocking the request — the reCAPTCHA site key is missing or unregistered. See Settings.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = isFirebaseConfigured();

  useEffect(() => {
    if (!configured) {
      // Async tick — no synchronous setState in an effect (lint gate is strict).
      (async () => {
        await Promise.resolve();
        setUser(null);
        setLoading(false);
      })();
      return;
    }
    let unsubAuth: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const bundle = await getFirebaseBundle();
        if (cancelled) return;
        const { onAuthStateChanged } = await import('firebase/auth');
        unsubAuth = onAuthStateChanged(bundle.auth, (u) => {
          if (cancelled) return;
          setUser(u);
          setLoading(false);
        });
      } catch (err) {
        if (cancelled) return;
        setUser(null);
        setLoading(false);
        // Surfaced via Settings; sign-in stays disabled gracefully.
        console.warn('Auth initialization failed:', err instanceof Error ? err.message : err);
      }
    })();
    return () => {
      cancelled = true;
      unsubAuth?.();
    };
  }, [configured]);

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    try {
      const bundle = await getFirebaseBundle();
      const { signInWithEmailAndPassword } = await import('firebase/auth');
      await signInWithEmailAndPassword(bundle.auth, email, password);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const signUp = async (email: string, password: string): Promise<SignInResult> => {
    try {
      const bundle = await getFirebaseBundle();
      const { createUserWithEmailAndPassword } = await import('firebase/auth');
      await createUserWithEmailAndPassword(bundle.auth, email, password);
      // Fresh account — start clean. If the local library is untouched demo
      // content, wipe it so it doesn't upload to the new account. Real local
      // edits are kept and pushed by the first-upload flow (spec §11).
      if (useBookbound.getState().isDemoSeed) {
        useBookbound.getState().flushLocalDemoData();
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const signOut = () => {
    void getFirebaseBundle()
      .then(async (bundle) => {
        const { signOut: signOutFn } = await import('firebase/auth');
        await signOutFn(bundle.auth);
      })
      .catch(() => undefined);
  };

  return (
    <AuthContext.Provider value={{ user, loading, configured, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
