/** POST /admin/logout — 清除会话 Cookie */
import { clearSessionCookie } from '../_shared/admin.js';
import { json } from '../_shared/core.js';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function onRequest(context) {
  if (context.request.method !== 'POST') {
    return json({ message: 'Method not allowed.' }, 405, { ...NO_STORE, Allow: 'POST' });
  }
  return json({ ok: true }, 200, {
    ...NO_STORE,
    'Set-Cookie': clearSessionCookie(context.request),
  });
}
