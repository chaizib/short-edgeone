/** /admin — 跳转到静态管理页面 */
export function onRequest(context) {
  const target = new URL('/admin.html', context.request.url);
  return Response.redirect(target.toString(), 302);
}
