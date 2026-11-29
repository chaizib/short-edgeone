/**
 * GET /:slug — 短链跳转
 *
 * EdgeOne Makers Cloud Function (Node.js 20)
 * 改编自原作者 x-dr 的 https://github.com/x-dr/short (functions/[id].js)
 * 404 页面内联为字符串；每次跳转更新 visits / lastAccessed，供后台清理使用。
 * 安全加固：内部错误不外泄，UA / Referer 长度截断。
 */

import { SLUG_PATTERN, beijingTime, clientIp, getLinkStore } from './_shared/core.js';

const NOT_FOUND_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">
    <title>404 - Page Not Found</title>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; color: #333; padding: 30px; text-align: center; }
        h1 { font-size: 36px; margin-bottom: 20px; }
        p { font-size: 18px; margin-bottom: 30px; }
        a { color: #007bff; text-decoration: none; }
    </style>
</head>
<body>
    <h1>404 - Page Not Found</h1>
    <p>Sorry, the page you are looking for does not exist.</p>
    <p>Please check if you have entered the correct URL.</p>
</body>
</html>`;

function notFound() {
  return new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: {
      'content-type': 'text/html;charset=UTF-8',
      'cache-control': 'no-store',
    },
  });
}

export async function onRequest(context) {
  const { request, params } = context;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD' },
    });
  }

  const slug = params?.id || '';
  if (!SLUG_PATTERN.test(slug)) {
    return notFound();
  }

  const store = getLinkStore();
  let link;
  try {
    link = await store.get(`links/${slug}.json`, { type: 'json' });
  } catch (error) {
    console.error('[short] lookup failed', error);
    return notFound();
  }
  if (!link?.url) {
    return notFound();
  }

  const accessedAt = new Date().toISOString();

  // 统计与日志失败都不阻断跳转
  try {
    await store.setJSON(`links/${slug}.json`, {
      ...link,
      visits: (Number(link.visits) || 0) + 1,
      lastAccessed: accessedAt,
    });

    const id = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    await store.setJSON(`logs/${id}.json`, {
      url: link.url,
      slug,
      referer: (request.headers.get('Referer') || '').slice(0, 500),
      ua: (request.headers.get('user-agent') || '').slice(0, 300),
      ip: clientIp(context),
      create_time: beijingTime(),
      createdAt: accessedAt,
    });
  } catch (error) {
    console.error('[short] visit record failed', error);
  }

  return Response.redirect(link.url, 302);
}
