import { z } from 'zod';
import type { Command, Audit } from '../shared';

const id = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[^/\x00-\x1f]+$/)
  .refine((v) => v !== '.' && v !== '..' && !/^__.*__$/.test(v));
const text = z.string().trim().min(1).max(160);
const moderation = { id, hide: z.boolean(), reason: z.string().trim().min(3).max(400) };
const httpsImage = z.url({ protocol: /^https$/ }).max(2048);
export function commandSchema(demo: boolean) {
  const image = demo ? httpsImage.or(z.string().regex(/^\/api\/images\/[a-f0-9-]{36}\.jpg$/)) : httpsImage;
  return z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('accounts'), ...moderation }),
    z.object({ kind: z.literal('posts'), ...moderation }),
    z.object({ kind: z.literal('comments'), postId: id, ...moderation }),
    z.object({
      kind: z.literal('destinations'),
      place: z.object({
        id,
        name: text,
        regionVi: text,
        title: text,
        region: text,
        subtitle: text,
        duration: text,
        about: z.string().trim().min(1).max(4000),
        category: z.enum(['Beaches', 'Mountains', 'Heritage', 'Rivers']),
        image,
        dailyBudget: z.number().int().positive().max(1e10),
        hidden: z.boolean(),
      }),
    }),
  ]);
}
export const command = commandSchema(false);

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function authorize(uid: string, admins: Set<string>, action?: Command) {
  if (!admins.has(uid)) throw new Problem(403, 'Tài khoản chưa được cấp quyền quản trị.');
  if (action?.kind === 'accounts' && admins.has(action.id)) {
    throw new Problem(403, 'Không thể thay đổi trạng thái quản trị viên.');
  }
}

export function auditEntry(actor: string, cmd: Command): Audit {
  const base = { actor, id: crypto.randomUUID(), createdAt: Date.now() };
  if (cmd.kind === 'destinations')
    return {
      ...base,
      action: cmd.place.hidden ? 'Ẩn điểm đến' : 'Lưu điểm đến',
      target: cmd.place.id,
      reason: cmd.place.name,
    };
  const action =
    cmd.kind === 'accounts'
      ? cmd.hide
        ? 'Khóa tài khoản'
        : 'Mở khóa tài khoản'
      : (cmd.hide ? 'Ẩn ' : 'Khôi phục ') + (cmd.kind === 'posts' ? 'bài viết' : 'bình luận');
  return {
    ...base,
    action,
    target: cmd.kind === 'comments' ? cmd.postId + '/' + cmd.id : cmd.id,
    reason: cmd.reason,
  };
}

export function conflict(): never {
  throw new Problem(409, 'Dữ liệu đã thay đổi hoặc không tồn tại. Hãy tải lại.');
}
