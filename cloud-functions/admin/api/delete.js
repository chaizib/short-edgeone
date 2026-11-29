/** POST /admin/api/delete — 删除单条短链及其 URL 索引（需已登录） */
import { getAdminEnv, originAllowed, readSessionCookie } from '../../_shared/admin.js';
import { SLUG_PATTERN, getLinkStore, hashText, json } from '../../_shared/core.js';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return json({ message: 'Method not allowed.' }, 405, { ...NO_STORE, Allow: 'POST' });
  }

  const config = getAdminEnv(env);
  if (!config) {
    return json({ message: 'Admin not configured.' }, 500, NO_STORE);
  }
  if (!readSessionCookie(request, config.sessionSecret)) {
    return json({ message: 'Unauthorized.' }, 401, NO_STORE);
  }
  if (!originAllowed(request, env)) {
    return json({ message: 'Invalid origin.' }, 403, NO_STORE);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ message: 'Invalid JSON body.' }, 400, NO_STORE);
  }

  const slug = body?.slug;
  if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) {
    return json({ message: 'Invalid slug.' }, 400, NO_STORE);
  }

  try {
    const store = getLinkStore();
    const link = await store.get(`links/${slug}.json`, { type: 'json' });
    if (!link) {
      return json({ message: 'Link not found.' }, 404, NO_STORE);
    }

    await store.delete(`links/${slug}.json`);
    const urlHash = link.urlHash || hashText(link.url || '');
    if (urlHash) {
      await store.delete(`url-index/${urlHash}.json`);
    }

    return json({ ok: true, deleted: slug }, 200, NO_STORE);
  } catch (error) {
    console.error('[admin] delete failed', error);
    return json({ message: 'Failed to delete link.' }, 500, NO_STORE);
  }
}
