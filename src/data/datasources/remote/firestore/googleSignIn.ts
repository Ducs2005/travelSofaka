import { GoogleAuthProvider, signInWithPopup, type Auth, type UserCredential } from 'firebase/auth';

export async function signInWithGoogle(auth: Auth): Promise<UserCredential | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    return await signInWithPopup(auth, provider);
  } catch (error) {
    if ((error as { code?: string } | null)?.code === 'auth/popup-closed-by-user') return null;
    throw error;
  }
}

export async function clearGoogleSignIn(): Promise<void> {}
