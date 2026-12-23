import type { UserProfile } from '@/domain/entities/user';
import { useAuthStore } from '@/presentation/stores/authStore';

export type ProfileDraft = Pick<UserProfile, 'displayName' | 'bio' | 'location'> & { photoUri?: string };

export async function saveProfile(
  uid: string,
  draft: ProfileDraft,
  upload: (uri: string, uid: string) => Promise<string>,
  persist: (data: Partial<UserProfile>) => Promise<unknown>,
) {
  const checkAccount = () => {
    if (useAuthStore.getState().user?.uid !== uid) throw Error('Tài khoản đã thay đổi.');
  };
  checkAccount();
  const displayName = draft.displayName.trim();
  if (!displayName) throw Error('Tên hiển thị không được để trống.');
  const avatarUrl = draft.photoUri ? await upload(draft.photoUri, uid) : undefined;
  checkAccount();
  const changes = {
    displayName, location: draft.location?.trim() ?? '', bio: draft.bio?.trim() ?? '',
    ...(avatarUrl ? { avatarUrl } : {}),
  };
  await persist({ uid, ...changes });
  useAuthStore.getState().applyProfileEdit(uid, changes);
}
