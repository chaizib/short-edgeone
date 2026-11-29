/**
 * POST /create — 创建短链
 *
 * EdgeOne Makers Cloud Function (Node.js 20)
 * 改编自原作者 x-dr 的 https://github.com/x-dr/short (functions/create.js)
 * 存储层由 Cloudflare D1 SQL 改为 EdgeOne Blob（强一致）。
 * 安全加固：API 限流、长度上限、slug 白名单、内部错误不外泄。
 */

import {
  CORS_HEADERS,
  MAX_URL_LENGTH,
  SLUG_PATTERN,
  beijingTime,
  clientIp,
  getLinkStore,
  hashText,
  json,
  rateLimit,
} from './_shared/core.js';

const URL_PATTERN = /^https?:\/\/.{3,}$/;
const CREATE_LIMIT_PER_HOUR = 10;

function randomSlug(length = 4) {
  const characters = '1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return json({ message: 'Method not allowed.' }, 405, {
      ...CORS_HEADERS,
      Allow: 'POST, OPTIONS',
    });
  }

  const store = getLinkStore();
  const ip = clientIp(context);
  const limited = await rateLimit(store, 'create', ip, CREATE_LIMIT_PER_HOUR);
  if (!limited.allowed) {
    return json(
      { message: 'Too many requests. Please try again later.' },
      429,
      { ...CORS_HEADERS, 'Retry-After': String(limited.retryAfter) }
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ message: 'Invalid JSON body.' }, 400, CORS_HEADERS);
  }

  const { url, slug } = payload ?? {};

  if (typeof url !== 'string' || !url) {
    return json({ message: 'Missing required parameter: url.' }, 400, CORS_HEADERS);
  }
  if (url.length > MAX_URL_LENGTH || !URL_PATTERN.test(url)) {
    return json({ message: 'Illegal format: url.' }, 400, CORS_HEADERS);
  }

  let target;
  try {
    target = new URL(url);
  } catch {
    return json({ message: 'Illegal format: url.' }, 400, CORS_HEADERS);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return json({ message: 'Illegal format: url.' }, 400, CORS_HEADERS);
  }

  if (slug !== undefined && slug !== '' && !SLUG_PATTERN.test(slug)) {
    return json(
      { message: 'Illegal slug: use 2-10 letters or digits.' },
      400,
      CORS_HEADERS
    );
  }

  // Makers 预览网关会把 request.url / Host 改写为内部地址，
  // 因此优先使用部署时配置的 PUBLIC_BASE_URL 生成对外短链。
  const requestUrl = new URL(request.url);
  const configuredBase = typeof env?.PUBLIC_BASE_URL === 'string'
    ? env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')
    : '';
  const publicHost = (
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    requestUrl.host
  ).split(',')[0].trim();
  const forwardedProto = (request.headers.get('x-forwarded-proto') || '')
    .split(',')[0].trim();
  const publicProto = forwardedProto ||
    (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicHost)
      ? requestUrl.protocol.replace(':', '')
      : 'https');
  const origin = configuredBase || `${publicProto}://${publicHost}`;
  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    // ignore invalid configured base; fall back to request-derived checks
  }
  if (
    target.host === originHost ||
    target.host === publicHost ||
    target.host === requestUrl.host
  ) {
    return json(
      { message: 'You cannot shorten a link to the same domain.' },
      400,
      CORS_HEADERS
    );
  }

  const userAgent = (request.headers.get('user-agent') || '').slice(0, 300);
  const createdAt = new Date().toISOString();
  const create_time = beijingTime();
  const urlHash = hashText(url);

  function record(finalSlug) {
    return {
      slug: finalSlug,
      url,
      urlHash,
      ip,
      ua: userAgent,
      status: 1,
      create_time,
      createdAt,
      visits: 0,
      lastAccessed: null,
    };
  }

  try {
    if (slug) {
      const existing = await store.get(`links/${slug}.json`, { type: 'json' });
      if (existing) {
        if (existing.url === url) {
          return json({ slug, link: `${origin}/${slug}` }, 200, CORS_HEADERS);
        }
        return json({ message: 'Slug already exists.' }, 409, CORS_HEADERS);
      }
    }

    const urlIndexKey = `url-index/${urlHash}.json`;
    const indexed = await store.get(urlIndexKey, { type: 'json' });
    if (indexed?.slug) {
      const indexedLink = await store.get(`links/${indexed.slug}.json`, { type: 'json' });
      if (indexedLink?.url === url) {
        return json(
          { slug: indexed.slug, link: `${origin}/${indexed.slug}` },
          200,
          CORS_HEADERS
        );
      }
    }

    let finalSlug = slug;
    if (finalSlug) {
      await store.setJSON(`links/${finalSlug}.json`, record(finalSlug), { onlyIfNew: true });
      const saved = await store.get(`links/${finalSlug}.json`, { type: 'json' });
      if (saved?.url !== url) {
        return json({ message: 'Slug already exists.' }, 409, CORS_HEADERS);
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const candidate = randomSlug(4);
        await store.setJSON(`links/${candidate}.json`, record(candidate), { onlyIfNew: true });
        const saved = await store.get(`links/${candidate}.json`, { type: 'json' });
        if (saved?.url === url) {
          finalSlug = candidate;
          break;
        }
      }
      if (!finalSlug) {
        return json(
          { message: 'Could not allocate a slug, please retry.' },
          503,
          CORS_HEADERS
        );
      }
    }

    await store.setJSON(urlIndexKey, { slug: finalSlug, url }, { onlyIfNew: true });
    const winner = await store.get(urlIndexKey, { type: 'json' });
    if (winner?.slug && winner.slug !== finalSlug) {
      const winnerLink = await store.get(`links/${winner.slug}.json`, { type: 'json' });
      if (winnerLink?.url === url) {
        if (!slug) {
          await store.delete(`links/${finalSlug}.json`);
        }
        return json(
          { slug: winner.slug, link: `${origin}/${winner.slug}` },
          200,
          CORS_HEADERS
        );
      }
    }

    return json({ slug: finalSlug, link: `${origin}/${finalSlug}` }, 200, CORS_HEADERS);
  } catch (error) {
    console.error('[short] create failed', error);
    return json({ message: 'Internal server error.' }, 500, CORS_HEADERS);
  }
}
