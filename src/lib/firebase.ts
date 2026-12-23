/**
 * Firebase client — the only module that touches `import.meta.env` and the
 * Firebase SDK. The config is public-by-design (it identifies the project,
 * it is not a credential), but it is injected at build time from env vars —
 * never committed. See .env.example.
 *
 * The SDK is loaded lazily (dynamic import) so it stays out of the v1 bundle;
 * the MVP keeps working fully local when Firebase is not configured.
 */

import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  /** reCAPTCHA site key for App Check. Optional — when absent, the app
   *  stays local-only and shows a clear message instead of a broken sign-in. */
  recaptchaKey?: string;
}

// Static property access — Vite inlines import.meta.env.VITE_* references at
// build time; dynamic access would be left as a runtime lookup and always
// come back empty in production. Keep these names verbatim.

export function getFirebaseConfig(): FirebaseConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID.trim();
  if (!apiKey || !projectId || !appId) return null;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim() || `${projectId}.firebaseapp.com`;
  return {
    apiKey,
    projectId,
    appId,
    authDomain,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.trim() || undefined,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim() || undefined,
    recaptchaKey: import.meta.env.VITE_FIREBASE_RECAPTCHA_KEY.trim() || undefined
  };
}

export const isFirebaseConfigured = (): boolean => getFirebaseConfig() !== null;


export interface FirebaseBundle {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
}

let bundlePromise: Promise<FirebaseBundle> | null = null;

export function getFirebaseBundle(): Promise<FirebaseBundle> {
  if (!bundlePromise) bundlePromise = buildBundle();
  return bundlePromise;
}

async function buildBundle(): Promise<FirebaseBundle> {
  const config = getFirebaseConfig();
  if (!config) {
    throw new Error(
      'Firebase is not configured. Set the VITE_FIREBASE_* env vars (see .env.example) to enable sign-in and sync.'
    );
  }

  const [{ initializeApp, getApps }, { getAuth }, { getFirestore }] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore')
  ]);

  const options: Record<string, unknown> = {
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId
  };
  if (config.storageBucket) options.storageBucket = config.storageBucket;
  if (config.messagingSenderId) options.messagingSenderId = config.messagingSenderId;

  const app = getApps()[0] ?? initializeApp(options);

  // Register App Check when the reCAPTCHA site key is configured. App Check
  // is enrolled in the backend (ENFORCED) — without the site key, sign-in and
  // sync will be rejected by the API, and the UI surfaces that clearly.
  if (config.recaptchaKey) {
    try {
      const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import('firebase/app-check');
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(config.recaptchaKey),
        isTokenAutoRefreshEnabled: true
      });
    } catch (err) {
      console.warn('App Check registration failed:', err);
    }
  }

  return { app, auth: getAuth(app), firestore: getFirestore(app) };
}
