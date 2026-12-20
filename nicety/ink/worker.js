// nicety.ink: Nicety's pages at the root of their own address. Files are served first; this answers only what no file
// does, as worker/index.js does for the farm.
//   /.well-known/… and /auth/…   plain not-found: kept free, never a page (the app's own file there is served before this)
//   /feed.xml                    the passages of the last seven days, newest first, for a feed reader
//   /books/<book>/<gone passage>/  the Book's page, saying the passage has left it
//   anything else                the shelf, saying the page is gone
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    const notFound = () => new Response('Not found\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    if (path.startsWith('/.well-known/') || path === '/auth' || path.startsWith('/auth/')) return notFound()
    if (request.method !== 'GET' && request.method !== 'HEAD') return notFound()
    if (path === '/feed.xml') return feed(env, url, request.method)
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
    const [shelf, book, more] = path.split('/').slice(1)
    const left = shelf === 'books' && more && /^[a-z0-9-]+$/.test(book) ? await page(`/books/${book}/left/`) : null
    return left ?? (await page('/gone/')) ?? notFound()
  },
}

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The feed of the days' passages, written as it is asked for, since the day turns without the site being built. The
 *  calendar is the one the home page reads (today/…, written by nicety/build.mjs). */
async function feed(env, url, method) {
  const get = async (at) => { const r = await env.ASSETS.fetch(new Request(new URL(at, url))); if (!r.ok) throw new Error(at); return r.json() }
  const about = await get('/today/about.json')
  const now = Math.floor((Date.now() - about.hour * 36e5) / 864e5) - about.first
  const files = new Map(), days = []
  for (let n = now; n >= Math.max(0, now - 6); n -= 1) {
    const m = ((n % about.length) + about.length) % about.length, k = Math.floor(m / about.perFile)
    if (!files.has(k)) files.set(k, await get(`/today/${k}.json`))
    days.push([n, files.get(k)[m % about.perFile]])
  }
  const site = `${url.protocol}//${url.host}`
  const when = (n) => new Date((about.first + n) * 864e5 + about.hour * 36e5).toISOString()
  const entries = days.map(([n, r]) => {
    const [id, title, writer] = about.books[r[0]], link = `${site}${about.at}${id}/${r[1]}/`
    const word = r[4] ?? (/<mark>(.*?)<\/mark>/.exec(r[2])?.[1] ?? '').replace(/<[^>]+>/g, '')
    const day = new Date((about.first + n) * 864e5).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    const line = r[2].replace(/<\/span><span class="para">/g, '</p><p>').replace(/<\/?span[^>]*>/g, '')
    const html = `<blockquote><p>${line}</p></blockquote><p>${xml(writer)}, <cite>${xml(title)}</cite></p><p><a href="${link}">Read this passage</a></p>`
    return `<entry><id>${site}/feed/${when(n).slice(0, 10)}</id><title>${xml(`${day}: ${word ? `${word}, from ` : ''}${title}`)}</title><link href="${xml(link)}"/><updated>${when(n)}</updated><author><name>${xml(writer)}</name></author><content type="html">${xml(html)}</content></entry>`
  })
  const body = `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${site}/feed.xml</id><title>Nicety: today’s passage</title><subtitle>A passage from a classic Book each day, with the word it teaches.</subtitle><link rel="self" href="${site}/feed.xml"/><link href="${site}/"/><updated>${when(now)}</updated>${entries.join('')}</feed>\n`
  return new Response(method === 'HEAD' ? null : body, { headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=900' } })
}
