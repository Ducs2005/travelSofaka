import { CloudinaryStorageDataSource } from './CloudinaryStorageDataSource';
import { PostStorageDataSource } from './PostStorageDataSource';
import { compressImageForUpload } from './imageCompression';
import type { CompressedImage } from './imageCompression';

/** Cổng lưu trữ ảnh bài viết và ảnh đại diện. */
export interface PostImageStorage {
  compressImage(localUri: string): Promise<CompressedImage>;
  /** Nén ảnh rồi upload, trả về URL công khai */
  uploadPostImage(localUri: string, authorUid: string): Promise<string>;
  uploadAvatarImage(localUri: string, userUid: string): Promise<string>;
}

/**
 * Đề bài quy định lưu trữ ảnh bằng Cloudinary, nên Cloudinary là nhà cung cấp chính.
 * - Có `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME` → Cloudinary (miễn phí 25GB, không cần thẻ)
 * - Không cấu hình                          → Firebase Storage (chỉ là adapter dự phòng, cần gói Blaze)
 */
export function createPostImageStorage(): PostImageStorage {
  return process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME
    ? new CloudinaryStorageDataSource()
    : new PostStorageDataSource();
}

export { compressImageForUpload };
export type { CompressedImage };
