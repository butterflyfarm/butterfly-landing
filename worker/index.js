// Runs only for an address no file answers (files are served first, without this).
//   /.well-known/…    plain not-found: kept free, never the farm's page
//   everything else   the farm
// Nicety's old addresses (/nicety/…) are sent to nicety.ink by public/_redirects, before this.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const notFound = () => new Response('Not found\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    if (url.pathname.startsWith('/.well-known/')) return notFound()
    if (request.method !== 'GET' && request.method !== 'HEAD') return notFound()
    // asked for afresh: what the browser says it already holds is about its own address, not this page
    const farm = await env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method }))
    if (!farm.ok) return notFound()
    const headers = new Headers(farm.headers)
    headers.set('cache-control', 'no-store')
    return new Response(farm.body, { status: 200, headers })
  },
}
