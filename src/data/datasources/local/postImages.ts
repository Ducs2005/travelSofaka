import * as files from 'expo-file-system/legacy';

// Only remove copies created here. A legacy URI may point into the user's gallery.
function target(postId: string) {
  if (!files.documentDirectory || !/^post_[0-9]+_[a-z0-9]+$/.test(postId)) return;
  return files.documentDirectory + 'pending-' + postId;
}

export async function discardCopy(postId: string, uri?: string) {
  const prefix = target(postId);
  if (!prefix || !uri || !uri.startsWith(prefix) || !/^\.[a-z0-9]{1,6}$/.test(uri.slice(prefix.length))) return;
  await files.deleteAsync(uri, { idempotent: true }).catch(() => console.warn('Không dọn được ảnh bài viết.'));
}

export async function preserveImage(postId: string, source: string) {
  const prefix = target(postId);
  if (!prefix) throw Error('Không mở được thư mục lưu ảnh.');
  const ext = source.split(/[?#]/)[0].match(/\.[a-z0-9]{1,6}$/i)?.[0].toLowerCase() ?? '.jpg';
  const uri = prefix + ext;
  try {
    await files.copyAsync({ from: source, to: uri });
    const info = await files.getInfoAsync(uri);
    if (!info.exists || !info.size) throw Error('Ảnh không có dữ liệu.');
    return uri;
  } catch (error) {
    await discardCopy(postId, uri);
    throw error;
  }
}
