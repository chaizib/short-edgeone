/**
 * 管理后台鉴权：scrypt 密码校验 + HMAC 签名会话 + 登录失败锁定
 * 改编自 x-dr/short，MIT License，Copyright (c) 2023 x-dr
 *
 * 依赖环境变量（在 EdgeOne 控制台配置，切勿提交到仓库）：
 *   ADMIN_PASSWORD_RECORD = <saltHex>:<scryptHashHex>
 *   ADMIN_SESSION_SECRET  = <32 字节随机 hex>
 */

import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { hashText } from './core.js';

const COOKIE_NAME = 'short_admin';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOCK_THRESHOLD = 5;
const LOCK_MS = 15 * 60 * 1000;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };

export function getAdminEnv(env = {}) {
  const passwordRecord = env.ADMIN_PASSWORD_RECORD;
  const sessionSecret = env.ADMIN_SESSION_SECRET;
  if (
    typeof passwordRecord !== 'string' ||
    !/^[0-9a-f]+:[0-9a-f]+$/i.test(passwordRecord) ||
    typeof sessionSecret !== 'string' ||
    !/^[0-9a-f]{64,}$/i.test(sessionSecret)
  ) {
    return null;
  }
  return { passwordRecord, sessionSecret };
}

export function verifyPassword(password, passwordRecord) {
  try {
    const [saltHex, hashHex] = passwordRecord.split(':');
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length !== 64) return false;
    const actual = scryptSync(String(password), Buffer.from(saltHex, 'hex'), 64, SCRYPT_OPTIONS);
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function createSession(sessionSecret) {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const signature = createHmac('sha256', Buffer.from(sessionSecret, 'hex'))
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

export function verifySession(token, sessionSecret) {
  if (typeof token !== 'string') return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;

  const expected = createHmac('sha256', Buffer.from(sessionSecret, 'hex'))
    .update(payload)
    .digest();
  let given;
  try {
    given = Buffer.from(signature, 'base64url');
  } catch {
    return false;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data?.v === 1 && typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function readSessionCookie(request, sessionSecret) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE_NAME) {
      return verifySession(rest.join('='), sessionSecret);
    }
  }
  return false;
}

// Makers 预览网关会把 cloud function 的 request.url 改写成内部 http URL，
// 因此对外校验必须基于 Host / X-Forwarded-* 头，而不是 request.url。
function hostCandidates(request) {
  const values = [];
  for (const name of ['x-forwarded-host', 'host']) {
    const raw = request.headers.get(name);
    if (raw) {
      for (const part of raw.split(',')) {
        const host = part.trim().replace(/:\d+$/, '');
        if (host) values.push(host);
      }
    }
  }
  try {
    values.push(new URL(request.url).host.replace(/:\d+$/, ''));
  } catch {
    // ignore malformed internal URL
  }
  return values;
}

function publicHost(request) {
  return hostCandidates(request)[0] || '';
}

function isSecureRequest(request) {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) return forwardedProto.split(',')[0].trim() === 'https';
  const host = publicHost(request);
  return !(host.startsWith('localhost') || host.startsWith('127.0.0.1'));
}

export function sessionCookie(token, request) {
  const secure = isSecureRequest(request) ? 'Secure; ' : '';
  return `${COOKIE_NAME}=${token}; Path=/admin; HttpOnly; ${secure}SameSite=Strict; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

export function clearSessionCookie(request) {
  const secure = isSecureRequest(request) ? 'Secure; ' : '';
  return `${COOKIE_NAME}=; Path=/admin; HttpOnly; ${secure}SameSite=Strict; Max-Age=0`;
}

export function originAllowed(request, env = {}) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.replace(/:\d+$/, '');
    // 绑定的自定义域名：EdgeOne 会把函数内部 Host 改写成 *.edgeone.cool，
    // 因此显式放行 PUBLIC_BASE_URL 的 host（浏览器实际访问的公开域名）。
    let publicBaseHost = '';
    if (typeof env?.PUBLIC_BASE_URL === 'string' && env.PUBLIC_BASE_URL.trim()) {
      try {
        publicBaseHost = new URL(env.PUBLIC_BASE_URL.trim()).host.replace(/:\d+$/, '');
      } catch {
        // ignore malformed PUBLIC_BASE_URL
      }
    }
    // Makers 预览网关可能把 Host 改写为内部域名，此时以同源预览域作为兜底；
    // Cookie 仍是 SameSite=Strict，跨站无法带着会话访问写接口。
    return (
      hostCandidates(request).includes(originHost) ||
      originHost === publicBaseHost ||
      originHost === 'localhost' ||
      originHost === '127.0.0.1' ||
      originHost.endsWith('.edgeone.cool')
    );
  } catch {
    return false;
  }
}

function failureKey(ip) {
  return `admin/fail-${hashText(ip)}.json`;
}

export async function isLocked(store, ip) {
  const record = await store.get(failureKey(ip), { type: 'json' });
  return Boolean(record?.until && record.until > Date.now());
}

export async function recordFailure(store, ip) {
  const now = Date.now();
  const key = failureKey(ip);
  const previous = (await store.get(key, { type: 'json' })) || { count: 0, last: 0 };
  const count = now - (previous.last || 0) > LOCK_MS ? 0 : previous.count || 0;
  const next = { count: count + 1, last: now, until: 0 };
  if (next.count >= LOCK_THRESHOLD) {
    next.until = now + LOCK_MS;
  }
  await store.setJSON(key, next);
  return next.until > now;
}

export async function clearFailures(store, ip) {
  await store.delete(failureKey(ip));
}
