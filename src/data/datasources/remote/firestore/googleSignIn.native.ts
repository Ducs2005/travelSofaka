import { Platform, TurboModuleRegistry } from 'react-native';
import { GoogleAuthProvider, signInWithCredential, type Auth, type UserCredential } from 'firebase/auth';

let googleSignin: typeof import('@react-native-google-signin/google-signin').GoogleSignin | undefined;

export async function signInWithGoogle(auth: Auth): Promise<UserCredential | null> {
  if (!TurboModuleRegistry.get('RNGoogleSignin')) {
    throw Object.assign(new Error('Google Sign-In native module is unavailable'), {
      code: 'auth/google-native-unavailable',
    });
  }

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!webClientId || (Platform.OS === 'ios' && !iosClientId)) {
    throw Object.assign(new Error('Missing Google OAuth client ID'), {
      code: 'auth/google-client-id-missing',
    });
  }

  const { GoogleSignin, isSuccessResponse } = await import('@react-native-google-signin/google-signin');
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  GoogleSignin.configure({ webClientId, iosClientId });
  googleSignin = GoogleSignin;

  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return null;
  if (!result.data.idToken) throw new Error('Google Sign-In did not return an ID token');
  return signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
}

export async function clearGoogleSignIn(): Promise<void> {
  await googleSignin?.signOut();
}
