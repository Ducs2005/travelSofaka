import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { auth, db } from '@/core/firebase/firebaseConfig';
import { UserProfile } from '@/domain/entities/user';
import { clearGoogleSignIn, signInWithGoogle } from './googleSignIn';

const PROFILE_CACHE_PREFIX = 'travelsofaka_profile_';

interface SimpleStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

function getProfileStorage(): SimpleStorage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const storage = require('@react-native-async-storage/async-storage').default;
    if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
      return storage as SimpleStorage;
    }
  } catch {
    // Môi trường Node test không có AsyncStorage native
  }
  return null;
}

async function cacheUserProfile(profile: UserProfile): Promise<void> {
  const storage = getProfileStorage();
  if (!storage) return;
  await storage.setItem(PROFILE_CACHE_PREFIX + profile.uid, JSON.stringify(profile)).catch(() => {});
}

async function readCachedUserProfile(uid: string): Promise<UserProfile | null> {
  const storage = getProfileStorage();
  if (!storage) return null;
  try {
    const raw = await storage.getItem(PROFILE_CACHE_PREFIX + uid);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

/** Map Firebase User → UserProfile domain entity */
function mapFirebaseUser(user: User, extra?: Partial<UserProfile>): UserProfile {
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? user.email?.split('@')[0] ?? 'User',
    avatarUrl: user.photoURL ?? '',
    tripsCount: 0,
    savedCount: 0,
    friendsCount: 0,
    createdAt: Date.now(),
    ...extra,
  };
}

export class AuthRemoteDataSource {
  /** Đăng nhập bằng email/password */
  async loginWithEmail(email: string, password: string): Promise<UserProfile> {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const profile = await this.resolveProfile(credential.user);
    await cacheUserProfile(profile);
    return profile;
  }

  /** Đọc hồ sơ từ Firestore, rơi về bộ nhớ đệm cục bộ hoặc Firebase Auth nếu ngoại tuyến */
  private async resolveProfile(firebaseUser: User): Promise<UserProfile> {
    try {
      const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
      if (snap.exists()) {
        const profile = { ...mapFirebaseUser(firebaseUser), ...(snap.data() as Partial<UserProfile>) };
        await cacheUserProfile(profile);
        return profile;
      }
    } catch {
      // Ngoại tuyến hoặc Firestore tạm gián đoạn: đọc bản đệm cục bộ
      const cached = await readCachedUserProfile(firebaseUser.uid);
      if (cached) return cached;
    }
    return mapFirebaseUser(firebaseUser);
  }

  /** Đăng nhập bằng Google và chỉ tạo hồ sơ khi chưa có. */
  async loginWithGoogle(): Promise<UserProfile | null> {
    try {
      const credential = await signInWithGoogle(auth);
      if (!credential) return null;

      const profileRef = doc(db, 'users', credential.user.uid);
      try {
        const profile = await runTransaction(db, async transaction => {
          const snap = await transaction.get(profileRef);
          if (snap.exists()) return snap.data() as UserProfile;

          const created = mapFirebaseUser(credential.user);
          transaction.set(profileRef, { ...created, createdAt: serverTimestamp() });
          return created;
        });
        await cacheUserProfile(profile);
        return profile;
      } catch (error) {
        if (auth.currentUser?.uid === credential.user.uid) {
          await signOut(auth);
        }
        throw error;
      }
    } catch (error) {
      await clearGoogleSignIn().catch(() => {});
      throw error;
    }
  }

  /** Đăng ký tài khoản mới */
  async registerWithEmail(email: string, password: string, name: string): Promise<UserProfile> {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(credential.user, { displayName: name });

    const profile: UserProfile = {
      uid: credential.user.uid,
      email,
      displayName: name,
      tripsCount: 0,
      savedCount: 0,
      friendsCount: 0,
      createdAt: Date.now(),
    };

    // Lưu profile lên Firestore
    await setDoc(doc(db, 'users', credential.user.uid), {
      ...profile,
      createdAt: serverTimestamp(),
    });
    await cacheUserProfile(profile);

    return profile;
  }

  async requestPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email);
  }

  /** Đăng xuất */
  async logout(): Promise<void> {
    await signOut(auth);
    await clearGoogleSignIn().catch(() => {});
  }

  /** Lấy user đang đăng nhập */
  getCurrentUser(): UserProfile | null {
    const user = auth.currentUser;
    if (!user) return null;
    return mapFirebaseUser(user);
  }

  /** Subscribe auth state thay đổi (an toàn cả khi khởi động lúc mất mạng) */
  onAuthChanged(callback: (user: UserProfile | null) => void): () => void {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        callback(null);
        return;
      }
      const profile = await this.resolveProfile(firebaseUser);
      callback(profile);
    });
  }

  /** Cập nhật profile */
  async updateProfile(uid: string, profile: Partial<UserProfile>): Promise<void> {
    await updateDoc(doc(db, 'users', uid), profile as Record<string, unknown>);
    if (profile.displayName && auth.currentUser?.uid === uid) {
      await updateProfile(auth.currentUser, { displayName: profile.displayName });
    }
    const existing = await readCachedUserProfile(uid);
    if (existing) {
      await cacheUserProfile({ ...existing, ...profile });
    }
  }
}
