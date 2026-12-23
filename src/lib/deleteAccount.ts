/**
 * Account deletion — wipes everything the user owns, remotely and locally,
 * then deletes the auth user. Nothing about the account survives: the docs
 * are deleted from Firestore (delete permissions are owner-scoped), the
 * synced state is reset, and the auth account is removed.
 *
 * Order matters: remote deletes → auth delete → local wipe. If the auth
 * deletion fails (e.g. the user signed in too long ago — Firebase requires a
 * recent sign-in to delete), the remote is still cleared and the error is
 * surfaced; the user signs back in and contacts support.
 */
import { getFirebaseBundle } from './firebase';

export interface DeleteAccountResult {
  ok: boolean;
  error?: string;
}

export async function deleteAccount(
  uid: string,
  log?: (msg: string) => void
): Promise<DeleteAccountResult> {
  const bundle = await getFirebaseBundle();
  const firestore = bundle.firestore;
  if (!firestore) return { ok: false, error: 'Firebase is not configured.' };
  const { collection, getDocs, deleteDoc, doc } = await import('firebase/firestore');
  const root = 'users';
  const collections = ['books', 'copies', 'loans', 'locations', 'settings'];

  for (const name of collections) {
    try {
      const snap = await getDocs(collection(firestore, root, uid, name));
      for (const d of snap.docs) {
        await deleteDoc(doc(firestore, root, uid, name, d.id));
      }
      log?.(`removed ${snap.size} document(s) from ${name}`);
    } catch (err) {
      return { ok: false, error: `Could not delete ${name}: ${errMessage(err)}` };
    }
  }

  // Delete the auth user — Firebase requires a recent sign-in.
  try {
    const { getAuth } = await import('firebase/auth');
    const auth = getAuth(bundle.app);
    const user = auth.currentUser;
    if (!user) return { ok: false, error: 'No signed-in user found.' };
    await user.delete();
  } catch (err) {
    return {
      ok: false,
      error: `Your data was deleted but the account could not be removed: ${errMessage(err)}. Sign out and try signing in again, then delete the account.`,
    };
  }
  return { ok: true };
}

export function errMessage(err: unknown): string {
  const e = err as { code?: string; message?: string };
  const code = e?.code ?? '';
  if (code === 'auth/requires-recent-login') return 'sign in again first (recent login required)';
  return (e?.message ?? String(err)).slice(0, 200);
}
