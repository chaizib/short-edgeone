/**
 * POST /admin/api/cleanup — 清理很久远 / 很少使用的短链、过期日志和限流键
 * 默认 dryRun=true，只有显式传 dryRun:false 才真正删除。
 */
import { getAdminEnv, originAllowed, readSessionCookie } from '../../_shared/admin.js';
import { getLinkStore, hashText, json } from '../../_shared/core.js';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const MAX_LINKS = 300;
const MAX_LOGS = 1500;
const MAX_RATELIMIT = 300;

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

  const days = Number(body?.days ?? 180);
  const minVisits = Number(body?.minVisits ?? 2);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    return json({ message: 'days must be an integer between 1 and 3650.' }, 400, NO_STORE);
  }
  if (!Number.isInteger(minVisits) || minVisits < 0 || minVisits > 100) {
    return json({ message: 'minVisits must be an integer between 0 and 100.' }, 400, NO_STORE);
  }

  const dryRun = body?.dryRun !== false;
  const now = Date.now();
  const cutoff = now - days * 86400000;

  try {
    const store = getLinkStore();
    const result = {
      dryRun,
      days,
      minVisits,
      scanned: { links: 0, logs: 0, ratelimit: 0 },
      deleted: { links: 0, logs: 0, ratelimit: 0 },
      truncated: { links: false, logs: false, ratelimit: false },
      samples: [],
    };

    const linkList = await store.list({ prefix: 'links/' });
    result.scanned.links = linkList.blobs.length;
    for (const blob of linkList.blobs) {
      if (result.deleted.links >= MAX_LINKS) {
        result.truncated.links = true;
        break;
      }
      const link = await store.get(blob.key, { type: 'json' });
      if (!link?.createdAt) continue;
      const createdMs = Date.parse(link.createdAt);
      const lastMs = link.lastAccessed ? Date.parse(link.lastAccessed) : createdMs;
      if (!Number.isFinite(createdMs) || createdMs >= cutoff) continue;

      const visits = Number(link.visits) || 0;
      const rarelyUsed = visits < minVisits;
      const stale = Number.isFinite(lastMs) && lastMs < cutoff;
      if (!rarelyUsed && !stale) continue;

      const slug = link.slug || blob.key.replace(/^links\/|\.json$/g, '');
      if (result.samples.length < 10) result.samples.push(slug);
      if (!dryRun) {
        await store.delete(blob.key);
        const urlHash = link.urlHash || hashText(link.url || '');
        if (urlHash) await store.delete(`url-index/${urlHash}.json`);
      }
      result.deleted.links += 1;
    }

    const logList = await store.list({ prefix: 'logs/' });
    result.scanned.logs = logList.blobs.length;
    for (const blob of logList.blobs) {
      if (result.deleted.logs >= MAX_LOGS) {
        result.truncated.logs = true;
        break;
      }
      const log = await store.get(blob.key, { type: 'json' });
      const createdMs = log?.createdAt ? Date.parse(log.createdAt) : NaN;
      if (!Number.isFinite(createdMs) || createdMs >= cutoff) continue;
      if (!dryRun) await store.delete(blob.key);
      result.deleted.logs += 1;
    }

    const limitList = await store.list({ prefix: 'ratelimit/' });
    result.scanned.ratelimit = limitList.blobs.length;
    for (const blob of limitList.blobs) {
      if (result.deleted.ratelimit >= MAX_RATELIMIT) {
        result.truncated.ratelimit = true;
        break;
      }
      const record = await store.get(blob.key, { type: 'json' });
      if (!record?.resetAt || record.resetAt > now) continue;
      if (!dryRun) await store.delete(blob.key);
      result.deleted.ratelimit += 1;
    }

    return json(result, 200, NO_STORE);
  } catch (error) {
    console.error('[admin] cleanup failed', error);
    return json({ message: 'Failed to run cleanup.' }, 500, NO_STORE);
  }
}
