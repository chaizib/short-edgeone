/**
 * POST /create — 创建短链
 *
 * EdgeOne Makers Cloud Function (Node.js 20)
 * 改编自原作者 x-dr 的 https://github.com/x-dr/short (functions/create.js)
 * 存储层由 Cloudflare D1 SQL 改为 EdgeOne Blob（强一致）。
 */

import { createHash } from 'node:crypto';
import { getStore } from '@edgeone/pages-blob';

const STORE_NAME = 'short-links';
const SLUG_PATTERN = /^[A-Za-z0-9]{2,10}$/;
const URL_PATTERN = /^https?:\/\/.{3,}$/;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: { ...CORS_HEADERS, ...extraHeaders },
  });
}

function randomSlug(length = 4) {
  const characters = '1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

function urlHash(url) {
  return createHash('sha256').update(url).digest('hex');
}

function beijingTime() {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date());
}

export async function onRequest(context) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return json({ message: 'Method not allowed.' }, 405, { Allow: 'POST, OPTIONS' });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ message: 'Invalid JSON body.' }, 400);
  }

  const { url, slug } = payload ?? {};

  if (typeof url !== 'string' || !url) {
    return json({ message: 'Missing required parameter: url.' }, 400);
  }
  if (!URL_PATTERN.test(url)) {
    return json({ message: 'Illegal format: url.' }, 400);
  }

  let target;
  try {
    target = new URL(url);
  } catch {
    return json({ message: 'Illegal format: url.' }, 400);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return json({ message: 'Illegal format: url.' }, 400);
  }

  if (slug !== undefined && slug !== '' && !SLUG_PATTERN.test(slug)) {
    return json(
      { message: 'Illegal slug: use 2-10 letters or digits.' },
      400
    );
  }

  const requestUrl = new URL(request.url);
  const origin = `${requestUrl.protocol}//${requestUrl.host}`;
  if (target.host === requestUrl.host) {
    return json({ message: 'You cannot shorten a link to the same domain.' }, 400);
  }

  const store = getStore({ name: STORE_NAME, consistency: 'strong' });
  const clientIP =
    context.clientIp ||
    request.headers.get('x-forwarded-for') ||
    request.headers.get('cf-connecting-ip') ||
    '';
  const userAgent = request.headers.get('user-agent') || '';
  const createdAt = new Date().toISOString();
  const create_time = beijingTime();

  try {
    if (slug) {
      const existing = await store.get(`links/${slug}.json`, { type: 'json' });
      if (existing) {
        if (existing.url === url) {
          return json({ slug, link: `${origin}/${slug}` });
        }
        return json({ message: 'Slug already exists.' }, 409);
      }
    }

    const urlIndexKey = `url-index/${urlHash(url)}.json`;
    const indexed = await store.get(urlIndexKey, { type: 'json' });
    if (indexed?.slug) {
      const indexedLink = await store.get(`links/${indexed.slug}.json`, { type: 'json' });
      if (indexedLink?.url === url) {
        return json({ slug: indexed.slug, link: `${origin}/${indexed.slug}` });
      }
    }

    let finalSlug = slug;
    if (finalSlug) {
      await store.setJSON(
        `links/${finalSlug}.json`,
        { slug: finalSlug, url, ip: clientIP, ua: userAgent, status: 1, create_time, createdAt },
        { onlyIfNew: true }
      );
      const saved = await store.get(`links/${finalSlug}.json`, { type: 'json' });
      if (saved?.url !== url) {
        return json({ message: 'Slug already exists.' }, 409);
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const candidate = randomSlug(4);
        await store.setJSON(
          `links/${candidate}.json`,
          { slug: candidate, url, ip: clientIP, ua: userAgent, status: 1, create_time, createdAt },
          { onlyIfNew: true }
        );
        const saved = await store.get(`links/${candidate}.json`, { type: 'json' });
        if (saved?.url === url) {
          finalSlug = candidate;
          break;
        }
      }
      if (!finalSlug) {
        return json({ message: 'Could not allocate a slug, please retry.' }, 503);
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
        return json({ slug: winner.slug, link: `${origin}/${winner.slug}` });
      }
    }

    return json({ slug: finalSlug, link: `${origin}/${finalSlug}` });
  } catch (error) {
    return json({ message: error?.message || 'Internal server error.' }, 500);
  }
}
