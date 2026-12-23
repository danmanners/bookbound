/**
 * Auth context — sign-in is opt-in. The MVP keeps working fully local
 * (localStorage) when sign-in is not configured or not used; the Firebase
 * SDK is lazy-loaded so it never touches the v1 bundle for signed-out users.
 */
import { createContext, useContext } from 'react';
import type { User } from 'firebase/auth';

export interface SignInResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  /** false → Firebase not configured; sign-in is intentionally disabled. */
  configured: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signUp: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
