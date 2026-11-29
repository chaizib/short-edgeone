/**
 * 公共工具：存储、响应、校验、限流
 * 改编自 x-dr/short，MIT License，Copyright (c) 2023 x-dr
 */

import { createHash } from 'node:crypto';
import { getStore } from '@edgeone/pages-blob';

export const STORE_NAME = 'short-links';
export const SLUG_PATTERN = /^[A-Za-z0-9]{2,10}$/;
export const MAX_URL_LENGTH = 2048;
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export function getLinkStore() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers });
}

export function hashText(text) {
  return createHash('sha256').update(String(text)).digest('hex');
}

export function beijingTime() {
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

export function clientIp(context) {
  return (
    context?.clientIp ||
    context?.request?.headers?.get('x-forwarded-for') ||
    context?.request?.headers?.get('cf-connecting-ip') ||
    'unknown'
  );
}

/** 每个 IP 在每个时间窗内最多 limit 次；窗口键按小时切分，清理任务会删除过期键 */
export async function rateLimit(store, bucket, identity, limit, windowMs = 3600000) {
  const now = Date.now();
  const windowId = Math.floor(now / windowMs);
  const key = `ratelimit/${bucket}/${hashText(identity)}:${windowId}`;
  const record = (await store.get(key, { type: 'json' })) || {
    count: 0,
    resetAt: (windowId + 1) * windowMs,
  };

  if (record.count >= limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }

  record.count += 1;
  await store.setJSON(key, record);
  return { allowed: true, remaining: Math.max(0, limit - record.count) };
}
