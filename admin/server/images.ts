import express from 'express';
import sharp from 'sharp';
import { imageTypes, maxImageBytes } from '../shared';
import { Problem } from './actions';

export async function prepareImage(raw: Buffer, mime: string) {
  if (!Buffer.isBuffer(raw) || !raw.length || !imageTypes.includes(mime))
    throw new Problem(415, 'Chọn một ảnh JPG, PNG hoặc WebP.');
  if (raw.length > maxImageBytes) throw new Problem(413, 'Ảnh vượt quá 10 MB.');
  try {
    const source = sharp(raw, { limitInputPixels: 50_000_000, failOn: 'warning' });
    const info = await source.metadata();
    if ('image/' + info.format !== mime || (info.pages ?? 1) > 1) throw new Error();
    // Apply EXIF orientation before discarding metadata, including GPS coordinates.
    return await source
      .rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' })
      .jpeg({ quality: 84 })
      .toBuffer();
  } catch {
    throw new Problem(422, 'Không đọc được ảnh. Hãy chọn ảnh tĩnh JPG, PNG hoặc WebP tối đa 50 megapixel.');
  }
}

export async function cloudinaryUpload(jpeg: Buffer, env = process.env, send: typeof fetch = fetch) {
  const cloud = env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  const preset =
    env.CLOUDINARY_DESTINATION_UPLOAD_PRESET?.trim() || env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim();
  if (!cloud || !preset) throw new Problem(503, 'Chưa cấu hình tải ảnh Cloudinary trên máy chủ.');
  const form = new FormData();
  form.set('upload_preset', preset);
  form.set('file', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'destination.jpg');
  try {
    const res = await send(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok)
      throw new Problem(
        502,
        res.status === 400 || res.status === 401 || res.status === 403
          ? 'Cloudinary từ chối ảnh. Kiểm tra cấu hình preset tải ảnh trên máy chủ.'
          : 'Cloudinary chưa nhận được ảnh. Hãy thử lại.',
      );
    const { secure_url } = (await res.json()) as { secure_url?: string };
    if (
      typeof secure_url !== 'string' ||
      secure_url.length > 2048 ||
      new URL(secure_url).protocol !== 'https:'
    )
      throw new Error();
    return secure_url;
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(502, 'Không nhận được đường dẫn ảnh từ Cloudinary. Hãy kiểm tra kết nối và thử lại.');
  }
}

// Mount only behind the admin access check, before parsing any image bytes.
export function imageRoutes(demo: boolean) {
  const router = express.Router();
  const samples = new Map<string, Buffer>();
  if (demo)
    router.get('/:filename', (req, res) => {
      const jpeg = samples.get(req.params.filename);
      if (!jpeg) throw new Problem(404, 'Không tìm thấy ảnh mẫu.');
      res.type('image/jpeg').send(jpeg);
    });
  router.post(
    '/',
    express.raw({ type: imageTypes, limit: maxImageBytes, inflate: false }),
    async (req, res) => {
      const jpeg = await prepareImage(req.body, req.get('Content-Type')?.split(';')[0] || '');
      if (!demo) return res.json({ url: await cloudinaryUpload(jpeg) });
      if (samples.size >= 30)
        throw new Problem(409, 'Bản mẫu đã lưu 30 ảnh. Khởi động lại bản mẫu để thử tiếp.');
      const filename = crypto.randomUUID() + '.jpg';
      samples.set(filename, jpeg);
      res.json({ url: '/api/images/' + filename });
    },
  );
  return router;
}
