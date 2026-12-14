// Runs only for an address no file answers (files are served first, without this).
//   /.well-known/…  and /nicety/auth/…   plain not-found: kept free, never the farm's page
//   /nicety/<book>/<gone passage>/       the Book's page, saying the passage has left it
//   /nicety/<anything else gone>         the shelf, saying the page is gone
//   everything else                      the farm, as before
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    const notFound = () => new Response('Not found\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    if (path.startsWith('/.well-known/') || path === '/nicety/auth' || path.startsWith('/nicety/auth/')) return notFound()
    if (request.method !== 'GET' && request.method !== 'HEAD') return notFound()

    const page = async (at, status) => {
      const found = await env.ASSETS.fetch(new Request(new URL(at, url), { headers: request.headers }))
      if (!found.ok) return null
      const headers = new Headers(found.headers)
      headers.set('cache-control', 'no-store')
      return new Response(found.body, { status, headers })
    }
    if (path === '/nicety' || path.startsWith('/nicety/')) {
      const [book, more] = path.split('/').slice(2)
      // a file that is simply missing (a picture, a font) is not a page
      if (/\.[a-z0-9]{2,5}$/i.test(path)) return notFound()
      const left = more && /^[a-z0-9-]+$/.test(book) ? await page(`/nicety/${book}/left/`, 404) : null
      return left ?? (await page('/nicety/gone/', 404)) ?? notFound()
    }
    return (await page('/', 200)) ?? notFound()
  },
}
