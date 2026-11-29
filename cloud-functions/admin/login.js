/**
 * POST /admin/login — 密码登录
 * scrypt 校验 + HMAC 签名会话 + 失败 5 次锁定 15 分钟（按 IP 哈希计数）
 */
import {
  clearFailures,
  createSession,
  getAdminEnv,
  isLocked,
  originAllowed,
  recordFailure,
  sessionCookie,
  verifyPassword,
} from '../_shared/admin.js';
import { clientIp, getLinkStore, json } from '../_shared/core.js';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const LOCK_MESSAGE = 'Too many failed attempts. Try again in 15 minutes.';

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return json({ message: 'Method not allowed.' }, 405, { ...NO_STORE, Allow: 'POST' });
  }

  const config = getAdminEnv(env);
  if (!config) {
    return json(
      { message: 'Admin not configured: set ADMIN_PASSWORD_RECORD and ADMIN_SESSION_SECRET in EdgeOne console.' },
      500,
      NO_STORE
    );
  }
  if (!originAllowed(request, env)) {
    return json({ message: 'Invalid origin.' }, 403, NO_STORE);
  }

  const store = getLinkStore();
  const ip = clientIp(context);
  if (await isLocked(store, ip)) {
    return json({ message: LOCK_MESSAGE }, 429, { ...NO_STORE, 'Retry-After': '900' });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ message: 'Invalid JSON body.' }, 400, NO_STORE);
  }

  const password = body?.password;
  if (typeof password !== 'string' || !verifyPassword(password, config.passwordRecord)) {
    const locked = await recordFailure(store, ip);
    return json(
      { message: locked ? LOCK_MESSAGE : 'Incorrect password.' },
      locked ? 429 : 401,
      NO_STORE
    );
  }

  await clearFailures(store, ip);
  return json({ ok: true }, 200, {
    ...NO_STORE,
    'Set-Cookie': sessionCookie(createSession(config.sessionSecret), request),
  });
}
