// nicety.ink: Nicety's pages at the root of their own address. Files are served first; this answers only what no file
// does, as worker/index.js does for the farm.
//   /.well-known/… and /auth/…   plain not-found: kept free, never a page
//   /<book>/<gone passage>/      the Book's page, saying the passage has left it
//   anything else                the shelf, saying the page is gone
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    const notFound = () => new Response('Not found\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    if (path.startsWith('/.well-known/') || path === '/auth' || path.startsWith('/auth/')) return notFound()
    if (request.method !== 'GET' && request.method !== 'HEAD') return notFound()
    // a file that is simply missing (a picture, a font) is not a page
    if (/\.[a-z0-9]{2,5}$/i.test(path)) return notFound()
    // asked for afresh: what the browser says it already holds is about its own address, not this page
    const page = async (at) => {
      const found = await env.ASSETS.fetch(new Request(new URL(at, url), { method: request.method }))
      if (!found.ok) return null
      const headers = new Headers(found.headers)
      headers.set('cache-control', 'no-store')
      return new Response(found.body, { status: 404, headers })
    }
    const [book, more] = path.split('/').slice(1)
    const left = more && /^[a-z0-9-]+$/.test(book) ? await page(`/${book}/left/`) : null
    return left ?? (await page('/gone/')) ?? notFound()
  },
}
