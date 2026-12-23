import { File } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { compressImageForUpload } from './imageCompression';
import type { CompressedImage } from './imageCompression';
import type { PostImageStorage } from './PostImageStorage';

interface CloudinaryUploadResponse {
  secure_url?: string;
  error?: { message?: string };
}

/**
 * Cloudinary — gói miễn phí 25GB, không cần thẻ thanh toán.
 * Upload trực tiếp từ client bằng "unsigned upload preset" (không nhúng API secret vào app).
 */
export class CloudinaryStorageDataSource implements PostImageStorage {
  compressImage(localUri: string): Promise<CompressedImage> {
    return compressImageForUpload(localUri);
  }

  uploadPostImage(localUri: string): Promise<string> {
    return this.uploadImage(localUri, process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim());
  }

  uploadAvatarImage(localUri: string): Promise<string> {
    const preset =
      process.env.EXPO_PUBLIC_CLOUDINARY_AVATAR_UPLOAD_PRESET?.trim() ||
      process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim();
    return this.uploadImage(localUri, preset);
  }

  private async uploadImage(localUri: string, preset: string | undefined): Promise<string> {
    const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
    if (!cloudName || !preset) throw new Error('Chưa cấu hình preset tải ảnh Cloudinary.');
    const compressed = await this.compressImage(localUri);
    const formData = new FormData();
    formData.append('upload_preset', preset);
    const image = Platform.OS === 'web'
      ? await (await fetch(compressed.uri)).blob()
      : new File(compressed.uri);
    formData.append('file', image, 'image.jpg');

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: 'POST', body: formData }
    );
    const json = (await response.json()) as CloudinaryUploadResponse;

    if (!response.ok || !json.secure_url?.startsWith('https://')) {
      throw new Error(json.error?.message ?? 'Upload ảnh lên Cloudinary thất bại.');
    }
    return json.secure_url;
  }
}
