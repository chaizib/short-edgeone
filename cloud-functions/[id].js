/**
 * GET /:slug — 短链跳转
 *
 * EdgeOne Makers Cloud Function (Node.js 20)
 * 改编自原作者 x-dr 的 https://github.com/x-dr/short (functions/[id].js)
 * 404 页面内联为字符串，避免依赖打包器的 HTML import。
 */

import { getStore } from '@edgeone/pages-blob';

const STORE_NAME = 'short-links';
const SLUG_PATTERN = /^[A-Za-z0-9]{2,10}$/;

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
    headers: { 'content-type': 'text/html;charset=UTF-8' },
  });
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

  const store = getStore({ name: STORE_NAME, consistency: 'strong' });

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

  try {
    const id = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    await store.setJSON(`logs/${id}.json`, {
      url: link.url,
      slug,
      referer: request.headers.get('Referer') || '',
      ua: request.headers.get('user-agent') || '',
      ip:
        context.clientIp ||
        request.headers.get('x-forwarded-for') ||
        request.headers.get('cf-connecting-ip') ||
        '',
      create_time: beijingTime(),
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    // 日志失败不应阻断跳转
    console.error('[short] visit log failed', error);
  }

  return Response.redirect(link.url, 302);
}
