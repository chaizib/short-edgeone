/** GET /admin/api/links — 列出短链（需已登录） */
import { getAdminEnv, readSessionCookie } from '../../_shared/admin.js';
import { getLinkStore, json } from '../../_shared/core.js';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const MAX_ITEMS = 500;

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'GET') {
    return json({ message: 'Method not allowed.' }, 405, { ...NO_STORE, Allow: 'GET' });
  }

  const config = getAdminEnv(env);
  if (!config) {
    return json({ message: 'Admin not configured.' }, 500, NO_STORE);
  }
  if (!readSessionCookie(request, config.sessionSecret)) {
    return json({ message: 'Unauthorized.' }, 401, NO_STORE);
  }

  try {
    const store = getLinkStore();
    const { blobs } = await store.list({ prefix: 'links/' });
    const items = await Promise.all(
      blobs.map(async (blob) => {
        const link = await store.get(blob.key, { type: 'json' });
        if (!link) return null;
        return {
          slug: link.slug || blob.key.replace(/^links\/|\.json$/g, ''),
          url: link.url || '',
          createdAt: link.createdAt || null,
          create_time: link.create_time || null,
          lastAccessed: link.lastAccessed || null,
          visits: Number(link.visits) || 0,
        };
      })
    );

    const filtered = items.filter(Boolean).sort((a, b) => {
      const ta = Date.parse(a.lastAccessed || a.createdAt || '') || 0;
      const tb = Date.parse(b.lastAccessed || b.createdAt || '') || 0;
      return tb - ta;
    });

    return json(
      {
        items: filtered.slice(0, MAX_ITEMS),
        total: filtered.length,
        truncated: filtered.length > MAX_ITEMS,
        totalVisits: filtered.reduce((sum, item) => sum + item.visits, 0),
      },
      200,
      NO_STORE
    );
  } catch (error) {
    console.error('[admin] list failed', error);
    return json({ message: 'Failed to list links.' }, 500, NO_STORE);
  }
}
