/** Temporary diagnostic endpoint - remove after debugging */
import { json } from './_shared/core.js';

export async function onRequest(context) {
  const { request, env } = context;
  const headers = request.headers;
  const base = typeof env?.PUBLIC_BASE_URL === 'string' ? env.PUBLIC_BASE_URL : '';
  let baseHost = '';
  try { baseHost = new URL(base).host; } catch {}
  return json({
    origin: headers.get('origin'),
    host: headers.get('host'),
    xForwardedHost: headers.get('x-forwarded-host'),
    xForwardedProto: headers.get('x-forwarded-proto'),
    requestUrl: request.url,
    publicBaseUrl: base ? '[set]' : '[empty]',
    publicBaseHost: baseHost,
  }, 200, { 'Cache-Control': 'no-store' });
}
