import express, { type ErrorRequestHandler } from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { imageRoutes } from './images';
import { authorize, commandSchema, Problem } from './actions';
import { demoStore } from './demo';
import { firebaseStore } from './firebase';
import type { Config } from '../shared';

const demo = process.argv.includes('--demo');
const root = (path: string) => fileURLToPath(new URL(path, import.meta.url));
if (!demo) {
  for (const name of ['../.env', '../../.env']) {
    if (existsSync(root(name))) process.loadEnvFile(root(name));
  }
}
const env = process.env;
const admins = new Set(
  demo
    ? ['demo']
    : (env.ADMIN_UIDS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
);
const firebase = {
  apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
};
if (!demo && (env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST)) {
  throw new Error('Không dùng biến emulator trong chế độ dữ liệu thật.');
}
if (!demo && (!admins.size || Object.values(firebase).some((v) => !v))) {
  throw new Error('Thiếu ADMIN_UIDS hoặc cấu hình Firebase. Xem admin/README.md.');
}
const config: Config = demo ? { demo } : { demo, firebase };
const store = demo ? demoStore() : firebaseStore(firebase.projectId, admins);
const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.googleapis.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (
    demo &&
    (!['localhost', '127.0.0.1'].includes(req.hostname) ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host))
  ) {
    throw new Problem(403, 'Chỉ dùng bản mẫu trên máy cục bộ.');
  }
  next();
});
app.get('/api/config', (_req, res) => res.json(config));
app.use('/api', async (req, res, next) => {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1] || '';
  if (!demo && !token) throw new Problem(401, 'Hãy đăng nhập.');
  const actor = await store.identify(token);
  authorize(actor, admins);
  res.locals.actor = actor;
  next();
});
app.use('/api/images', imageRoutes(demo));
const command = commandSchema(demo);
app.get('/api/data', async (_req, res) => res.json(await store.snapshot()));
app.post('/api/change', express.json({ limit: '32kb' }), async (req, res) => {
  const result = command.safeParse(req.body);
  if (!result.success)
    throw new Problem(400, 'Dữ liệu không hợp lệ. Kiểm tra các trường, URL HTTPS và ngân sách.');
  authorize(res.locals.actor, admins, result.data);
  await store.change(res.locals.actor, result.data);
  res.json({ ok: true });
});
const fail: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err.type === 'entity.too.large') res.status(413).json({ error: 'Tệp hoặc dữ liệu gửi lên quá lớn.' });
  else if (err instanceof Problem) res.status(err.status).json({ error: err.message });
  else {
    console.error('Admin API', err.code || err.name);
    res
      .status(500)
      .json({ error: 'Không thể hoàn tất yêu cầu. Kiểm tra quyền Firebase và tải lại dữ liệu.' });
  }
};
app.use(fail);
app.use(express.static(root('../dist')));
const port = Number(env.PORT || 4173);
app.listen(port, '127.0.0.1', () =>
  console.log(`Sofaka ${demo ? 'demo' : 'admin'} http://127.0.0.1:${port}`),
);
