// Nicety's website: every page of /nicety/ written as plain HTML from the data in nicety/data (format: FORMAT.md
// there; brought in by nicety/assets.sh). Run at each build (package.json) into public/nicety; what it writes is
// listed in public/nicety/.generated.json, so a page that has gone is taken away at the next run.
//
//   node nicety/build.mjs
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const DATA = join(HERE, 'data')
const OUT = resolve(HERE, '../public/nicety')
const SITE = 'https://butterfly.farm'

/** The App Store. Until the app is there, `url` is null and every invitation says it is coming and opens /nicety/app/.
 *  Once it is: the store address, and App Store Connect's campaign values (`pt` the provider, `ct` named by the place
 *  the link stands), which count installs from the site and track nobody on it. */
const STORE = { url: null, pt: null }
/** Names under /nicety/ that are not Books. */
const RESERVED = ['app', 'writers', 'privacy', 'support', 'auth', 'img', 'fonts', 'gone', 'search', 'sitemap.xml']
/** The Books shown in hand at the top of the shelf, where they are published. */

const json = async (path) => JSON.parse(await readFile(join(DATA, path), 'utf8'))
const shelf = await json('shelf.json')
/** Samples of what the app adds (the first lessons, one quiz question), for the app's page; shown as given, no more. */
const app = await json('app.json').catch(() => null)
const colors = Object.fromEntries(shelf.books.map((b) => [b.id, b.color]))
const books = new Map()
for (const b of shelf.books.filter((b) => b.published)) books.set(b.id, await json(`books/${b.id}.json`))
const writers = new Map()
for (const f of await readdir(join(DATA, 'writers'))) if (f.endsWith('.json')) { const w = await json(`writers/${f}`); writers.set(w.id, w) }
for (const b of shelf.books) if (RESERVED.includes(b.id)) throw new Error(`A Book's id is a reserved address: ${b.id}`)
const allPublished = shelf.books.every((b) => b.published)

// ---------------------------------------------------------------- text

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The data's one markup, *italic*, as HTML. `forms`: the taught word's forms to mark. `stage`: bracketed spans are
 *  stage directions (italic, the brackets upright). */
function rich(text, { forms, stage, sheet } = {}) {
  let s = text
  if (stage) s = s.replace(/\[([^\]]+)\]/g, '[\u0003$1\u0004]')
  if (forms?.length) {
    const any = [...forms].sort((a, b) => b.length - a.length).map(escRe).join('|')
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${any})(?![\\p{L}\\p{N}])`, 'giu'), '\u0001$1\u0002')
  }
  return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replaceAll('\u0001', sheet ? '<mark><button type="button" popovertarget="word-sheet">' : '<mark>').replaceAll('\u0002', sheet ? '</button></mark>' : '</mark>').replaceAll('\u0003', '<i class="sd">').replaceAll('\u0004', '</i>')
}
const plain = (s) => s.replace(/\*([^*]+)\*/g, '$1')
const paragraphs = (text, cls = '') => text.split(/\n{2,}/).map((p) => `<p${cls ? ` class="${cls}"` : ''}>${rich(p)}</p>`).join('\n')
/** An opening quotation mark hangs in the margin, as on the app's page. */
const hang = (html) => html.replace(/^([“‘])/, '<span class="hq">$1</span>')
const hasVerse = (text) => text.split(/\n{2,}/).some((b) => b.includes('\n'))
/** A line of verse: the edition's indent (spaces at its head) is kept as a step in. */
function verseLine(l, opts) {
  const indent = l.match(/^[ \u00a0]*/)[0].length
  return `<span class="l"${indent ? ` style="--i:${indent}"` : ''}>${hang(rich(l.slice(indent), opts))}</span>`
}
/** A quotation's body: paragraphs of prose, or verse with every line kept a line. */
function body(text, verse, opts) {
  return text.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n')
    if (!verse && lines.length === 1) return `<p>${hang(rich(lines[0], opts))}</p>`
    return `<p class="v">${lines.map((l) => verseLine(l, opts)).join('\n')}</p>`
  }).join('\n')
}
/** How a passage opens, in a line, for the contents and the page's title: from `opening`, which is the app's own
 *  (its first whole lines of verse, or its first sentences): the first line of verse, or the first sentence. */
function opening(p) {
  const whole = plain(p.opening).trim()
  let s = p.opening_is_verse ? whole.split('\n')[0].trim() : (whole.match(/^.{12,}?[.!?…]["”’]?(?=\s|$)/)?.[0] ?? whole)
  s = s.replace(/[,;:—]$/, '')
  // close a quotation left open, so the line reads as a line
  if ((s.match(/“/g)?.length ?? 0) > (s.match(/”/g)?.length ?? 0)) s += '”'
  return s
}
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
const roman = (n) => ROMAN.reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v } return s }, '')
/** A Book's date as its title page gives it: a plain year in Roman numerals, anything else as written. */
const titleDate = (b) => /^\d{3,4}$/.test(b.date ?? '') ? roman(+b.date) : (b.date ?? (b.year ? roman(b.year) : ''))
const clip = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:—]$/, '') + '…'
const firstSentence = (s) => plain(s).match(/^.+?[.!?]["”’)]?(?=\s|$)/)?.[0] ?? plain(s)
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------- colour (the app's lib/looks.ts, as written there)

const channels = (hex) => hex.slice(1).match(/../g).map((v) => parseInt(v, 16))
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0').toUpperCase()).join('')
const mix = (a, b, w) => { const A = channels(a), B = channels(b); return toHex(A.map((v, i) => v * (1 - w) + B[i] * w)) }
const luminance = (color) => {
  const [r, g, b] = channels(color).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
function least(color, toward, reads) {
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i += 1) { const w = (lo + hi) / 2; if (reads(mix(color, toward, w))) hi = w; else lo = w }
  return mix(color, toward, hi)
}
function step(color, paper, target) {
  const base = contrast(color, paper) >= target ? color
    : least(color, luminance(paper) > 0.5 ? '#000000' : '#FFFFFF', (c) => contrast(c, paper) >= target)
  return least(paper, base, (c) => contrast(c, paper) >= target)
}
/** A Book's world: its pages' paper, ink and accent from its cover's colour, light or dark. */
const bookLook = (dark, cover) => world(dark, cover, dark ? mix('#17151A', cover, 0.1) : mix('#FCFAF6', cover, 0.13))
/** The app's card (a word, a distinction): cream card stock, and the red of a catalogue card's rule. */
const cardLook = (dark) => world(dark, '#8E2F25', dark ? '#1C1815' : '#F6EFDD')
function world(dark, cover, page) {
  const seed = contrast(cover, page) >= (dark ? 7 : 5.6) ? cover
    : least(cover, dark ? '#FFFFFF' : '#000000', (c) => contrast(c, page) >= (dark ? 7 : 5.6))
  const ink = dark ? mix('#ECE6DA', cover, 0.1) : mix('#161616', seed, 0.28)
  return {
    paper: page, ink, soft: step(ink, page, dark ? 9 : 7.5), faint: step(ink, page, dark ? 7 : 6), accent: seed,
    uline: step(seed, page, 3.4), rule: step(seed, page, 2.1), hairline: step(ink, page, dark ? 1.45 : 1.3),
    surface: mix(page, seed, dark ? 0.09 : 0.07), tint: step(seed, page, dark ? 1.6 : 1.3), cover,
  }
}
const vars = (look) => Object.entries(look).map(([k, v]) => `--${k}:${v}`).join(';')
/** The cloth a Book's pages lie on: its cover's colour, filling the page behind the paper. By day the cover's colour
 *  as it is where dark words read well on it; otherwise deepened until light words do. At night, deepened further. */
const CHALK = '#FFFBF2', WALNUT = '#1F1612', NIGHT = '#0F0C0A'
function hallLook(dark, cover) {
  const deepen = (from, reads) => { let c = from; for (let w = 0.04; contrast(CHALK, c) < reads && w <= 1; w += 0.04) c = mix(from, NIGHT, w); return c }
  if (!dark && contrast(WALNUT, cover) >= 6.5) return { hall: cover, on: WALNUT, onsoft: mix(WALNUT, cover, 0.18) }
  const hall = dark ? deepen(mix(cover, NIGHT, 0.5), 8.5) : deepen(cover, 6.5)
  return { hall, on: CHALK, onsoft: mix(CHALK, hall, 0.18) }
}
function worldStyle(id) {
  const cover = colors[id] ?? '#84590F'
  const light = { ...bookLook(false, cover), ...hallLook(false, cover) }, dark = { ...bookLook(true, cover), ...hallLook(true, cover) }
  for (const [name, l] of [['light', light], ['dark', dark]]) {
    for (const k of ['ink', 'soft', 'faint', 'accent']) if (contrast(l[k], l.paper) < 4.5) throw new Error(`Contrast: ${id} ${name} ${k} reads ${contrast(l[k], l.paper).toFixed(2)} on its paper`)
    for (const k of ['on', 'onsoft']) if (contrast(l[k], l.hall) < 4.5) throw new Error(`Contrast: ${id} ${name} ${k} reads ${contrast(l[k], l.hall).toFixed(2)} on its cloth`)
  }
  return { light, dark, css: `<style>:root{${vars(light)}}@media (prefers-color-scheme:dark){:root{${vars(dark)}}}</style>` }
}
/** The room's own colours are in books.css; here for the browser's own chrome. */
const ROOM = { light: { paper: '#F3ECDD' }, dark: { paper: '#19130F' } }

// ---------------------------------------------------------------- the frame of every page

const assetHash = async (name) => createHash('sha1').update(await readFile(join(OUT, name))).digest('hex').slice(0, 8)
const CSS = `/nicety/books.css?v=${await assetHash('books.css')}`
const JS = `/nicety/books.js?v=${await assetHash('books.js')}`
/** A leaf arriving comes in from the side it was turned from. In the head, since it must be heard before the page is first drawn. */
const TURN = `\n<script>addEventListener('pagereveal',function(e){var f=window.navigation&&navigation.activation&&navigation.activation.from;if(!e.viewTransition||!f)return;var at=function(r){var l=document.querySelector('link[rel='+r+']');return l&&l.href===f.url};if(at('prev'))e.viewTransition.types.add('onward');else if(at('next'))e.viewTransition.types.add('back')})</script>`
const FLOWER = '<span class="flower" aria-hidden="true">❦\uFE0E</span>'

const storeHref = (ct) => STORE.url ? `${STORE.url}?${STORE.pt ? `pt=${STORE.pt}&` : ''}ct=${ct}&mt=8` : '/nicety/app/'
/** The words of an invitation: what it offers where the app can be had, and what it says until then. */
// what the app has that this site does not, said the same way wherever the app is mentioned
const ADDS = 'a hundred lessons, every word to browse by topic, a notebook for what you save, and quizzes'
const invite = (ct, live, soon = live) => `<a href="${storeHref(ct)}">${STORE.url ? live : soon}</a>`

const SHAPES = { covers: { w: 720, h: 900, widths: [360, 720] }, writers: { w: 400, h: 500, widths: [400] } }
function picture(kind, id, { alt = '', sizes, eager = false, cls = '', name = '' }) {
  const base = `/nicety/img/${kind}/${id}`, shape = SHAPES[kind]
  return `<picture><source type="image/avif" srcset="${shape.widths.map((w) => `${base}-${w}.avif ${w}w`).join(', ')}" sizes="${sizes}">`
    + `<img src="${base}.jpg" width="${shape.w}" height="${shape.h}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''}`
    + `${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}${name ? ` style="view-transition-name:${name}"` : ''}></picture>`
}
/** A writer's portrait in its frame; where none is cleared, a plain plate with their initial. */
function portrait(id, name, opts, cls = '') {
  const inside = existsSync(join(OUT, 'img/writers', `${id}.jpg`)) ? picture('writers', id, opts)
    : `<span class="plate-initial"${opts.alt ? ` role="img" aria-label="${esc(opts.alt)}"` : ' aria-hidden="true"'}>${esc(name[0])}</span>`
  return `<span class="frame${cls}">${inside}</span>`
}

function page({ path, title, description, world, kind, head = '', main, image, noindex = false, canonical = path }) {
  const url = SITE + canonical
  const paper = world ?? ROOM
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<meta name="theme-color" content="${paper.light.hall ?? paper.light.paper}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${paper.dark.hall ?? paper.dark.paper}" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="${kind === 'leaf' ? 'article' : 'website'}">
<meta property="og:site_name" content="Nicety">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image ?? '/nicety/img/link-preview.jpg'}">${image && !image.includes('/posters/') ? '' : '\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">'}
<meta name="twitter:card" content="${image && !image.includes('/posters/') ? 'summary' : 'summary_large_image'}">
<link rel="icon" type="image/png" href="/nicety/img/icon-book.png">
<link rel="apple-touch-icon" href="/nicety/img/icon-book.png">
<link rel="preload" as="font" type="font/woff2" href="/nicety/fonts/Newsreader-N16-400.woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
${world ? world.css : ''}${head}
<script src="${JS}" defer></script>
</head>
<body class="${world ? 'world' : 'room'} k-${kind}">
<a class="skip" href="#main">Skip to the reading</a>
<header class="top">
<a class="wordmark" href="/nicety/" aria-label="Nicety: the shelf">nicety.</a>
<nav aria-label="Nicety"><a href="/nicety/"${kind === 'shelf' ? ' aria-current="page"' : ''}>Books</a><a href="/nicety/app/"${kind === 'app' ? ' aria-current="page"' : ''}>The app</a></nav>
</header>
<main id="main">
${main}
</main>
<footer class="foot">
${FLOWER}
<nav aria-label="More">
<a href="/nicety/">Books</a><a href="/nicety/app/">The app</a><a href="/nicety/privacy/">Privacy</a><a href="/nicety/support/">Support</a><a href="mailto:hello@butterfly.farm">hello@butterfly.farm</a>
</nav>
<p>© 2026 <a href="/">Butterfly Farm Studio</a> Limited</p>
</footer>
</body>
</html>
`
}
const ld = (data) => `\n<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
const crumbs = (...items) => ld({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })),
})

// ---------------------------------------------------------------- the shelf

/** A Book standing on the shelf: its cover, and its name under the ledge. */
function standing(b, { sizes = '(min-width: 75em) 12em, (min-width: 56em) 18vw, (min-width: 37em) 22vw, (min-width: 30em) 30vw, 45vw', name = true } = {}) {
  const cover = `<span class="stand">${picture('covers', b.id, { sizes, name: name && b.published ? `cover-${b.id}` : '' })}</span>`
  const cap = `<span class="cap"><span class="t">${esc(b.title)}</span> <span class="w">${esc(b.writer)}</span>${b.published ? '' : ' <span class="sr">(not yet here)</span>'}</span>`
  return b.published ? `<a class="bk" href="/nicety/${b.id}/">${cover}${cap}</a>` : `<div class="bk soon">${cover}${cap}</div>`
}

function shelfPage(notice = '') {
  const open = shelf.books.filter((b) => b.published)
  const byWriter = new Map()
  for (const b of shelf.books) byWriter.set(b.writer_id, [...(byWriter.get(b.writer_id) ?? []), b])
  const groups = [...byWriter.values()].sort((a, b) => a[0].writer_sort.localeCompare(b[0].writer_sort))
  const list = (ids) => { const t = ids.map((b) => `<a href="/nicety/${b.id}/"><cite>${esc(b.title)}</cite></a>`); return t.length > 1 ? `${t.slice(0, -1).join(', ')} and ${t.at(-1)}` : t[0] }
  const main = `${notice ? `<p class="notice" role="status">${notice}</p>` : ''}
<div class="hero">
<h1>${shelf.books.length === 100 ? 'A hundred' : shelf.books.length} classic Books and a finer vocabulary, one passage at a time.</h1>
<p>Each passage teaches a word worth knowing. Fine points show how close words differ.</p>
</div>
<section class="shelf" aria-labelledby="shelf-h">
<div class="shelf-head">
<h2 id="shelf-h" class="label">The shelf</h2>
<div class="arrange" role="group" aria-label="Arrange the shelf" hidden><button type="button" data-arrange="subject" aria-pressed="true">By subject</button><button type="button" data-arrange="writer" aria-pressed="false">By writer</button></div>
</div>
${allPublished ? '' : `<p class="shelf-note">Open to read now: ${list(open)}. The other ${shelf.books.length - open.length} are on their way.</p>`}
<div class="tags" role="group" aria-label="Subjects" hidden><button type="button" data-tag="" aria-pressed="true">All</button>${shelf.tags.map((t) => `<button type="button" data-tag="${t.id}" aria-pressed="false">${esc(t.title)}</button>`).join('')}</div>
<p class="sr" role="status" id="shelf-count"></p>
<ul class="case" id="by-subject">
${shelf.books.map((b) => `<li data-tags="${b.tags.join(' ')}">${standing(b)}</li>`).join('\n')}
</ul>
<div class="case by-writer" id="by-writer" hidden>
${groups.map((g) => {
    const w = g[0], has = writers.has(w.writer_id)
    const framed = `<span class="stand">${portrait(w.writer_id, w.writer, { sizes: '8em' })}</span>`
    return `<section class="wr" aria-label="${esc(w.writer)}">
${has ? `<a class="portrait" href="/nicety/writers/${w.writer_id}/">${framed}<span class="cap"><span class="n">${esc(w.writer)}</span></span></a>` : `<div class="portrait">${framed}<span class="cap"><span class="n">${esc(w.writer)}</span></span></div>`}
${[...g].sort((a, b) => a.year - b.year).map((b) => standing(b, { sizes: '8em', name: false })).join('\n')}
</section>`
  }).join('\n')}
</div>
</section>
<aside class="app-band" aria-labelledby="app-h">
<h2 id="app-h" class="label">Nicety for iPhone</h2>
<p>The app adds ${ADDS}.</p>
<p class="small">${invite('shelf', 'Get it on the App Store', 'Coming soon to the App Store')}</p>
</aside>`
  return main
}

// ---------------------------------------------------------------- a Book

const bookImage = (id) => `/nicety/img/covers/${id}.jpg`
function byline(b) {
  const w = writers.has(b.writer.id) ? `<a href="/nicety/writers/${b.writer.id}/">${esc(b.writer.name)}</a>` : esc(b.writer.name)
  return `<p class="by"><i>by</i> <span class="caps">${w}</span></p>${b.translator ? `<p class="tr">translated by ${esc(b.translator)}</p>` : ''}`
}

function bookPage(b, notice = '') {
  const P = b.passages
  const words = new Set(P.flatMap((p) => p.words.map((w) => w.word))).size
  const parts = []
  for (const p of P) { if (parts.at(-1)?.part !== p.part) parts.push({ part: p.part, items: [] }); parts.at(-1).items.push(p) }
  const eachItsOwn = parts.length === P.length // a Book of sonnets: every passage is its own part
  const entry = (p) => `<li><a href="/nicety/${b.id}/${p.code}/"><span class="n">${p.number}</span><span class="o">${eachItsOwn && p.part ? `<span class="pt">${esc(p.part)}</span> ` : ''}${esc(opening(p))}</span><span class="wd">${esc(p.title)}</span></a></li>`
  const rows = (b.invitation ?? []).map((code) => P.find((p) => p.code === code)).filter(Boolean)
  const w = writers.get(b.writer.id)
  const date = titleDate(b)
  return `<article class="book">
<header class="hall">
${notice ? `<p class="notice" role="status">${notice}</p>` : ''}
<div class="cover">${picture('covers', b.id, { alt: `The cover of ${b.title}`, sizes: '(min-width: 52em) 24em, 72vw', eager: true, name: `cover-${b.id}` })}</div>
<div class="title-page">
<h1>${esc(b.title)}</h1>
${byline(b)}
<p><a class="pill" href="/nicety/${b.id}/${P[0].code}/">Begin reading</a></p>
<p class="counts">${date ? `<span class="date${/^[MDCLXVI]+$/.test(date) ? ' roman' : ''}">${esc(date)}</span> <span aria-hidden="true">·</span> ` : ''}${count(P.length, 'passage')} <span aria-hidden="true">·</span> ${count(words, 'word')}</p>
</div>
</header>
<div class="sheet">
<section class="about" aria-labelledby="about-h">
<h2 id="about-h" class="label">This Book</h2>
${paragraphs(b.about)}
${b.reading_note ? `<h2 class="label">Reading it</h2>\n${paragraphs(b.reading_note)}` : ''}
</section>
<section class="thread" aria-labelledby="thread-h">
<h2 id="thread-h" class="label">The passages</h2>
${eachItsOwn || parts.length === 1 ? `<ol class="entries">${P.map(entry).join('\n')}</ol>` : parts.map((g) => `${g.part ? `<h3>${esc(g.part)}</h3>` : ''}\n<ol class="entries">${g.items.map(entry).join('\n')}</ol>`).join('\n')}
</section>
${rows.length ? `<aside class="keep" aria-labelledby="keep-h">
<h2 id="keep-h" class="label">The notebook</h2>
<ul>${rows.map((p) => `<li><span class="kw">${esc(p.words[0].word)}</span><span class="km">${rich(p.words[0].meaning)}</span><span class="kq">${rich(p.opening.trim()).replace(/\n/g, '<br>')}</span></li>`).join('')}</ul>
<p>${invite('book', 'Nicety for iPhone', 'Nicety for iPhone')} lets you save words like these and quiz yourself on them, and adds a hundred lessons and every word to browse by topic.${STORE.url ? '' : ' Coming soon.'}</p>
</aside>` : ''}
${w ? `<section class="writer-note" aria-labelledby="writer-h">
<a class="portrait-link" href="/nicety/writers/${w.id}/" tabindex="-1" aria-hidden="true">${portrait(w.id, w.name, { sizes: '9em' })}</a>
<div>
<h2 id="writer-h" class="label">The writer</h2>
<p class="wn">${esc(w.name)}${w.dates ? ` <span class="dates">${esc(w.dates)}</span>` : ''}</p>
<p>${rich(w.intro.split(/\n{2,}/)[0])}</p>
<p><a class="more" href="/nicety/writers/${w.id}/">More on ${esc(w.name)}</a></p>
</div>
</section>` : ''}
</div>
</article>`
}

// ---------------------------------------------------------------- a passage

function quotation(p, sheet = false) {
  const verse = hasVerse(p.text)
  const opts = { forms: p.marked, stage: !!p.turns?.length, sheet }
  if (p.turns?.length) return p.turns.map((t) => `<div class="turn"><p class="speaker">${esc(t.speaker)}</p>\n${body(t.body, verse, opts)}</div>`).join('\n')
  return body(p.text, verse, opts)
}
/** A paraphrase's lines; a line that is only a name and a colon is its speaker. */
function paraphrase(text) {
  return text.replace(/^\n+|\s+$/g, '').split(/\n{2,}/).map((block) => `<p class="v">${block.split('\n').map((l) => /^[\p{Lu}][\p{L} .’'-]{0,30}:$/u.test(l) ? `<span class="speaker">${esc(l.slice(0, -1))}</span>` : verseLine(l)).join('\n')}</p>`).join('\n')
}

function passagePage(b, p) {
  const lead = p.words.find((w) => w.lead) ?? p.words[0]
  const others = p.words.filter((w) => w !== lead)
  const at = `/nicety/${b.id}/`
  const wordNote = (w, first) => `<div class="entry${first ? ' lead' : ''}">
<p class="headword"><dfn>${esc(w.word)}</dfn>${w.pronunciation ? ` <span class="pron">/${esc(w.pronunciation)}/</span>` : ''}</p>
${w.part_of_speech || w.register ? `<p class="pos">${[w.part_of_speech, w.register].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
<p class="gloss">${rich(w.meaning)}</p>
${first && p.explanation ? paragraphs(p.explanation, 'explanation') : ''}
${w.definition ? `<details class="full"><summary>The word in full</summary><p>${rich(w.definition)}</p></details>` : ''}
</div>`
  const fine = p.fine_points.map((f) => {
    const test = f.test_read
    return `<section class="fine" aria-label="A fine point: ${esc(f.words.map((w) => w.word).join(', '))}">
<h2 class="label">A fine point</h2>
<p class="close-words">${f.words.map((w) => w.met ? `<b>${esc(w.word)}</b>` : `<span>${esc(w.word)}</span>`).join(' <i aria-hidden="true">·</i> ')}</p>
${f.gloss ? `<p class="fgloss">${rich(f.gloss[0].toUpperCase() + f.gloss.slice(1))}.</p>` : ''}
${test ? `<dl class="test">${test.rungs.map((t) => `<div><dt>${rich(t.question)}</dt><dd>${rich(t.answer)}</dd></div>`).join('')}</dl>${test.rest ? `<p class="closing">${rich(test.rest)}</p>` : ''}` : f.test ? `<p>${rich(f.test)}</p>` : ''}
${f.parting ? paragraphs(f.parting) : ''}
${f.overlap ? paragraphs(f.overlap) : ''}
</section>`
  }).join('\n')
  const pe = p.plain_english && `<details class="plain">
<summary>Plain English</summary>
${p.plain_english_groups?.length ? `<div class="pairs">${p.plain_english_groups.map((g) => `<div class="o" aria-hidden="true">${body(g.original.replace(/^\n+|\s+$/g, '').replace(/^[\p{Lu}][\p{L} .’'-]{0,30}: /u, ''), true)}</div><div class="p">${paraphrase(g.paraphrase)}</div>`).join('\n')}</div>` : `<div class="p">${paraphrase(p.plain_english)}</div>`}
</details>`
  const credit = [esc(p.credit.writer), `<cite>${esc(p.credit.work)}</cite>`, p.part && !/^[^a-z]+$/.test(p.part) ? esc(p.part) : null, p.credit.translator ? `tr. ${esc(p.credit.translator)}` : null].filter(Boolean).join(', ')
  const size = hasVerse(p.text) || p.turns?.length ? '' : p.text.length <= 150 ? ' short' : p.text.length <= 330 ? ' middling' : ''
  return `<article class="leaf">
<h1 class="running"><a class="in" href="${at}">${esc(b.title)}</a> <span class="where">Passage ${p.number} of ${b.passages.length}</span></h1>
<div class="sheet page">
${p.context ? `<p class="context">${rich(p.context)}</p>` : ''}
<blockquote class="quotation${hasVerse(p.text) ? ' verse' : ''}${size}">
${quotation(p, true)}
</blockquote>
<p class="credit">${credit}</p>
${pe || ''}
<div id="word-sheet" class="word-sheet" popover role="dialog" aria-label="The word: ${esc(lead.word)}">
<p class="headword"><dfn>${esc(lead.word)}</dfn>${lead.pronunciation ? ` <span class="pron">/${esc(lead.pronunciation)}/</span>` : ''}</p>
${lead.part_of_speech || lead.register ? `<p class="pos">${[lead.part_of_speech, lead.register].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
<p class="gloss">${rich(lead.meaning)}</p>
<p class="sheet-ways"><a href="#word-h">The note on this word</a><button type="button" popovertarget="word-sheet" popovertargetaction="hide">Close</button></p>
</div>
</div>
<div class="sheet notes">
<section class="word" aria-labelledby="word-h">
<h2 id="word-h" class="label">The word</h2>
${wordNote(lead, true)}
${others.length ? `<h3 class="label also">Also in this passage</h3>\n${others.map((w) => wordNote(w, false)).join('\n')}` : ''}
</section>
${fine}
</div>
<nav class="onward" aria-label="This Book">
${p.next ? `<a class="pill" rel="next" href="${at}${p.next}/">Next passage</a>` : `<div class="end"><span class="star" aria-hidden="true">✦</span><p class="end-t">The end of <cite>${esc(b.title)}</cite></p><p>${invite('book-end', 'Quiz yourself on this Book in Nicety', 'Quiz yourself on this Book in Nicety, coming soon to iPhone')}</p></div>`}
<p class="ways">${p.previous ? `<a rel="prev" href="${at}${p.previous}/">Previous</a> <span aria-hidden="true">·</span> ` : ''}<a href="${at}">This Book</a>${p.next ? '' : ` <span aria-hidden="true">·</span> <a href="/nicety/">The shelf</a>`}</p>
</nav>
${p.next ? `<p class="app-line">${invite('passage', 'Get Nicety for iPhone', 'Nicety for iPhone')}${STORE.url ? ' for lessons, a notebook and quizzes.' : ' adds lessons, a notebook and quizzes. Coming soon.'}</p>` : ''}
</article>`
}

// ---------------------------------------------------------------- a writer

function writerPage(w) {
  const theirs = w.books.map((id) => shelf.books.find((b) => b.id === id)).filter(Boolean).sort((a, b) => a.year - b.year)
  return `<article class="writer">
<header>
${portrait(w.id, w.name, { alt: `${w.name}, a relief print after a portrait`, sizes: '(min-width: 37em) 15em, 11em', eager: true }, ' large')}
<h1>${esc(w.name)}</h1>
${w.dates ? `<p class="dates">${esc(w.dates)}</p>` : ''}
</header>
<div class="intro">
${paragraphs(w.intro)}
</div>
<section aria-labelledby="books-h">
<h2 id="books-h" class="label">Books</h2>
<div class="case small">${theirs.map((b) => `<div>${standing(b, { sizes: '9em' })}</div>`).join('\n')}</div>
<ul class="their">${theirs.map((b) => `<li>${b.published ? `<a href="/nicety/${b.id}/">${esc(b.title)}</a>` : `<span class="t">${esc(b.title)}</span>`} <span class="meta">${esc(b.date ?? b.year)}${b.translator ? ` · translated by ${esc(b.translator)}` : ''} · ${count(b.passages, 'passage')}${b.published ? '' : ' · soon'}</span>${books.has(b.id) ? `<p>${esc(firstSentence(books.get(b.id).about))}</p>` : ''}</li>`).join('\n')}</ul>
</section>
</article>`
}

// ---------------------------------------------------------------- the app

/** One distinction's card as the app shows it, chosen and written out by Nicety (`distinction` in app.json): the plate
 *  of questions, how the words part, and under *In the books* one word's passage at a time. The words in full are
 *  left out here, and each passage's note is folded, to keep the card to a phone's length. */
function distinctionCard() {
  const c = app?.distinction
  if (!c) return ''
  const passage = (p, word) => `<figure>
<figcaption><span class="work">${esc(p.work)}</span> <i>${esc(p.writer)}${p.translator ? `, tr. ${esc(p.translator)}` : ''}${p.date ? `, ${esc(p.date)}` : ''}</i></figcaption>
${p.context ? `<p class="ctx">${rich(p.context)}</p>` : ''}
${p.scene ? `<p class="ctx">${rich(p.scene)}</p>` : ''}
<blockquote>${quotation({ ...p, marked: p.mark })}</blockquote>
${p.explanation ? `<details><summary>Why it shows ${esc(word)}</summary>${paragraphs(p.explanation)}</details>` : ''}
${books.has(p.book) ? `<p class="open"><a href="/nicety/${p.book}/${p.code}/">Open <cite>${esc(p.work)}</cite></a></p>` : ''}
</figure>`
  return `<section class="nuance" aria-labelledby="nuance-h">
<h2 id="nuance-h">Nuance, on a card</h2>
<p>Close words share a card in the app: a question that picks each one, how they part, and passages where great writers show the difference.</p>
<div class="card" aria-label="${esc(c.title)}">
<div class="plate-q">
<p class="label">A fine point</p>
<p class="kind">${esc(c.kind)}</p>
${c.plate ? `<dl class="test">${c.plate.rungs.map((t) => `<div><dt>${rich(t.question)}</dt><dd>${esc(t.word)}</dd></div>`).join('')}</dl>${c.plate.rest ? `<p class="closing">${rich(c.plate.rest)}</p>` : ''}` : `<p class="alone">${c.words.map(esc).join(' <i aria-hidden="true">·</i> ')}</p>`}
</div>
${c.in_use && c.in_use_first ? `<h3 class="label">In use</h3>\n${paragraphs(c.in_use)}` : ''}
${c.parting ? paragraphs(c.parting) : ''}
${c.overlap ? `<p><i>Where they meet.</i> ${rich(c.overlap)}</p>` : ''}
${c.which_word ? `<h3 class="label">Which word?</h3>\n${paragraphs(c.which_word)}` : ''}
${c.in_use && !c.in_use_first ? `<h3 class="label">In use</h3>\n${paragraphs(c.in_use)}` : ''}
<h3 class="label">In the books</h3>
<div class="pick" role="group" aria-label="Choose a word" hidden>${c.in_the_books.map((g, i) => `<button type="button" aria-pressed="${i === 0}">${esc(g.word)}</button>`).join('')}</div>
${c.in_the_books.map((g) => `<div class="for"><p class="for-word">${esc(g.word)}</p>\n${g.passages.map((p) => passage(p, g.word)).join('\n')}</div>`).join('\n')}
</div>
</section>`
}
const cardCss = `<style>.card{${vars(cardLook(false))}}@media (prefers-color-scheme:dark){.card{${vars(cardLook(true))}}}</style>`

/** The road's first lessons: the first with what it holds, in order; the next two by name. */
function lessonsSample() {
  if (!app?.lessons?.length) return ''
  const onShelf = (work) => shelf.books.find((b) => b.published && b.title === work)
  const item = (it) => {
    const ws = `<span class="ws">${it.words.map(esc).join(' <i aria-hidden="true">·</i> ')}</span>`
    if (it.kind === 'distinction') return `<li>${ws}<span class="note">${rich(it.gloss)}</span></li>`
    if (it.kind !== 'passage') return `<li>${ws}</li>`
    const b = onShelf(it.work), work = `<cite>${esc(it.work)}</cite>`
    return `<li>${ws}<span class="note">a passage from ${b ? `<a href="/nicety/${b.id}/">${work}</a>` : work}, by ${esc(it.writer)}</span></li>`
  }
  const [first, ...rest] = app.lessons
  return `<section class="sample" aria-labelledby="lessons-h">
<h2 id="lessons-h">${app.lessons_total === 100 ? 'A hundred' : app.lessons_total} lessons</h2>
<p>Each lesson takes one subject, such as wit, love or ambition, and pairs passages with the differences between close words. It ends in a short quiz that opens the next.</p>
<ol class="road">
<li><p class="label">Lesson ${first.number}</p><h3>${esc(first.title)}</h3><p>${rich(first.intro)}</p>
<ol class="items">${first.items.slice(0, 5).map(item).join('')}</ol>
${first.items.length > 5 ? `<p class="more-items">And ${first.items.length - 5} more: ${count(first.distinctions, 'distinction')} and ${count(first.passages, 'passage')} in all, then the quiz.</p>` : ''}</li>
${rest.map((l) => `<li><p class="label">Lesson ${l.number}</p><h3>${esc(l.title)}</h3><p>${rich(l.description)}</p></li>`).join('\n')}
</ol>
</section>`
}

/** One question from the first lesson's quiz. The page's script shuffles the choices and answers a choice as the app
 *  does; without it, the question and its answer are simply read. */
function quizSample() {
  const q = app?.question
  if (!q?.gap) return ''
  const list = [...q.choices].sort()
  const or = `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`
  return `<section class="sample" aria-labelledby="quiz-h">
<h2 id="quiz-h">Quizzes</h2>
<p>Quiz yourself on the words you are learning, on a topic or on a Book. Nothing is scored, and there are no streaks, points or badges.</p>
<div class="quiz" data-answer="${esc(q.answer)}">
<p class="label">From lesson ${q.lesson_number}, ${esc(q.lesson)}</p>
<p class="stem">${esc(q.gap.before)}<span class="blank"><span class="sr">blank</span></span>${esc(q.gap.after)}</p>
<div class="choices" role="group" aria-label="Which word fits?" hidden>${list.map((c) => `<button type="button">${esc(c)}</button>`).join('')}</div>
<p class="why" role="status" hidden>${rich(q.why)}</p>
<div class="unscripted"><p>${esc(or[0].toUpperCase() + or.slice(1))}?</p><details><summary>The answer</summary><p>${rich(q.why)}</p></details></div>
</div>
</section>`
}

function appPage() {
  return `<article class="app">
<header class="app-head">
<img src="/nicety/img/icon-book.png" width="120" height="120" alt="The Nicety app icon: a small red leather book">
<div>
<h1>Nicety</h1>
<p class="sub">Words &amp; Nuance, for iPhone</p>
</div>
</header>
<p class="lede">The Books are free to read on this site. The app adds ${ADDS}.</p>
<p class="store">${STORE.url ? `<a class="pill" href="${storeHref('app')}">Get Nicety on the App Store</a> <span>Free, with no ads and nothing to buy.</span>` : 'Coming soon to the App Store. Free, with no ads and nothing to buy.'}</p>
<div class="prose">
<p>Nicety is for readers who know everyday English well and want the words just beyond it: the exact word for a judgment, a feeling or a manner, and the difference between two words that almost mean the same thing. It teaches them through a hundred classic Books, each read through its most memorable passages.</p>

${distinctionCard()}

${lessonsSample()}

${quizSample()}

<h2>Also in the app</h2>
<dl class="adds">
<div><dt>Browse</dt><dd>Every word gathered by topic. Search finds any word, Book or lesson, and shows what a word means, how it differs from its neighbors, and where great writers used it.</dd></div>
<div><dt>A notebook</dt><dd>Tap the bookmark on any word, distinction or passage to save it.</dd></div>
<div><dt>Your place</dt><dd>The app keeps your place in every Book, and can put up to four passages a day on your lock screen, if you choose.</dd></div>
</dl>

<h2>Quiet by design</h2>
<p>Nicety is free, with no ads and nothing to buy. There is no account to make, and what you save and read stays on your iPhone. The <a href="/nicety/privacy/">privacy policy</a> has the details.</p>

<h2>Credits</h2>
<p class="small">The quotations are in the public domain. The notes on them, the covers and the portraits are © 2026 Butterfly Farm Studio Limited.</p>
</div>
</article>`
}

// ---------------------------------------------------------------- writing it out

const pages = [] // { path, html, listed }
const add = (path, html, listed = true) => pages.push({ path, html, listed })
const describe = 'Read a hundred classic Books through their most memorable passages and learn the words in them: what each means, and how close words differ. Free to read, from Nicety, the iPhone vocabulary app.'

add('/nicety/', page({
  path: '/nicety/', kind: 'shelf', title: 'Nicety: classic Books and a finer vocabulary, one passage at a time', description: describe, main: shelfPage(),
  head: ld({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Nicety', url: `${SITE}/nicety/`, publisher: { '@type': 'Organization', name: 'Butterfly Farm Studio Limited', url: `${SITE}/` } }),
}))
add('/nicety/gone/', page({
  path: '/nicety/gone/', canonical: '/nicety/', noindex: true, kind: 'shelf', title: 'Nicety: the shelf', description: describe,
  main: shelfPage('That page is no longer here. These are the Books on the shelf.'),
}), false)
add('/nicety/app/', page({
  path: '/nicety/app/', kind: 'app', title: 'Nicety: Words & Nuance, for iPhone',
  description: 'A free iPhone vocabulary app for readers who want the words just beyond everyday English, taught through passages from a hundred classic Books.',
  main: appPage(),
  head: cardCss + ld({
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Nicety: Words & Nuance', operatingSystem: 'iOS',
    applicationCategory: 'EducationalApplication', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, url: `${SITE}/nicety/app/`,
    author: { '@type': 'Organization', name: 'Butterfly Farm Studio Limited', url: `${SITE}/` },
  }),
}))

// The picture a shared link shows: a poster, where nicety/posters.mjs has made one (it reads what each should say
// from nicety/.posters.json, written here); until then, the Book's cover.
const posters = []
function poster(file, spec) {
  posters.push({ file, ...spec })
  return existsSync(join(OUT, 'img/posters', file)) ? `/nicety/img/posters/${file}` : null
}
/** What a passage's poster quotes: its first sentences, or its first lines of verse, as many as read well at that size. */
function posterLines(p) {
  const whole = (p.turns?.length ? p.turns[0].body : p.text).trim(), room = 150
  const ends = /(?:[.!?…]|—(?=["”’]))["”’)]*$/
  const blocks = whole.split(/\n{2,}/)
  const verse = blocks[0].includes('\n') && blocks[0].split('\n').every((l) => l.trim().length <= 75)
  let s = whole
  if (whole.length > room || (!verse && blocks.length > 3)) {
    if (verse) {
      const lines = blocks[0].split('\n').map((l) => l.trim())
      let n = 1
      while (n < lines.length && n < 5 && lines.slice(0, n + 1).join('\n').length <= room) n++
      // end on a line that ends a sentence, where one of the lines kept does
      let end = n
      while (end > 1 && !ends.test(lines[end - 1])) end--
      s = lines.slice(0, ends.test(lines[end - 1]) ? end : n).join('\n')
    } else {
      // whole sentences, across at most three paragraphs
      s = ''
      let paras = 0
      out: for (const block of blocks) {
        if (++paras > 3) break
        const sentences = block.replace(/\s*\n\s*/g, ' ').match(/.+?(?:(?<!\b(?:Mr|Mrs|Ms|Dr|St|Messrs|Mme|Mlle|M|Esq|Col|Capt|Rev|Hon|vs|etc|i\.e|e\.g))[.!?…]["”’)]*(?=\s|$)|$)/gs) ?? [block]
        for (const [i, t] of sentences.entries()) {
          if ((s + t).length + 1 > room) break out
          s += (i ? '' : s ? '\n' : '') + t
        }
      }
      if (!s) {
        // one long sentence: as far as its last clause that fits
        const one = blocks[0].replace(/\s*\n\s*/g, ' '), cut = one.slice(0, room), clause = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(': '), cut.lastIndexOf(' — '))
        s = clause > 60 ? cut.slice(0, clause) : clip(one, room)
      }
    }
    if (!ends.test(s)) s = s.replace(/[,;:—…\s]+$/, '') + '…'
  } else if (!verse) s = blocks.map((b) => b.replace(/\s*\n\s*/g, ' ')).join('\n')
  if ((s.match(/“/g)?.length ?? 0) > (s.match(/”/g)?.length ?? 0)) s += '”'
  return { html: rich(s, { forms: p.marked, stage: !!p.turns?.length }).replace(/\n+/g, '<br>'), verse }
}

for (const b of books.values()) {
  const world = worldStyle(b.id)
  const cloth = { hall: world.light.hall, on: world.light.on, onsoft: world.light.onsoft }
  const bookPoster = poster(`${b.id}.jpg`, { kind: 'book', ...cloth, cover: b.id, title: esc(b.title), writer: esc(b.writer.name), counts: `${count(b.passages.length, 'passage')} · ${count(new Set(b.passages.flatMap((p) => p.words.map((w) => w.word))).size, 'word')}` }) ?? bookImage(b.id)
  const at = `/nicety/${b.id}/`
  const about = clip(firstSentence(b.about) + ` Read it through ${b.passages.length} of its most memorable passages, each with a note on the word it teaches.`, 300)
  const bookLd = ld({
    '@context': 'https://schema.org', '@type': 'Book', name: b.title, author: { '@type': 'Person', name: b.writer.name },
    ...(b.year ? { datePublished: String(b.year) } : {}), url: SITE + at, image: SITE + bookImage(b.id),
  }) + crumbs(['Nicety', '/nicety/'], [b.title, at])
  add(at, page({ path: at, kind: 'title', world, title: `${b.title}, by ${b.writer.name} | Nicety`, description: about, image: bookPoster, main: bookPage(b), head: bookLd }))
  add(`${at}left/`, page({
    path: `${at}left/`, canonical: at, noindex: true, kind: 'title', world, title: `${b.title}, by ${b.writer.name} | Nicety`, description: about, image: bookPoster,
    main: bookPage(b, `That passage has left this Book. Here is <cite>${esc(b.title)}</cite> as it stands.`),
  }), false)
  for (const p of b.passages) {
    if (p.code === 'left') throw new Error('A passage code is a reserved address')
    const path = `${at}${p.code}/`
    const line = opening(p)
    const links = `${p.previous ? `\n<link rel="prev" href="${at}${p.previous}/">` : ''}${p.next ? `\n<link rel="next" href="${at}${p.next}/">` : ''}`
      + TURN
    add(path, page({
      path, kind: 'leaf', world, image: poster(`${b.id}/${p.code}.png`, { kind: 'passage', ...cloth, ...posterLines(p), writer: esc(p.credit.writer), work: esc(p.credit.work) }) ?? bookPoster,
      title: `${/^[“‘]/.test(line) ? line : `“${line.replace(/…$/, '')}”`} ${b.title} | Nicety`,
      description: clip(plain(p.text).replace(/\s*\n+\s*/g, ' / '), 240) + ` (${p.credit.writer}, ${p.credit.work}; the word: ${p.title})`,
      main: passagePage(b, p), head: links + crumbs(['Nicety', '/nicety/'], [b.title, at], [`Passage ${p.number}`, path]),
    }))
  }
}
for (const w of writers.values()) {
  const path = `/nicety/writers/${w.id}/`
  add(path, page({
    path, kind: 'writer-page', title: `${w.name}${w.dates ? ` (${w.dates})` : ''} | Nicety`, description: clip(plain(w.intro.split(/\n{2,}/)[0]), 300),
    ...(w.portrait ? { image: `/nicety/img/writers/${w.id}.jpg` } : {}), main: writerPage(w), head: crumbs(['Nicety', '/nicety/'], [w.name, path]),
  }))
}

// take away what the last run wrote, then write
const manifest = join(OUT, '.generated.json')
if (existsSync(manifest)) for (const f of JSON.parse(await readFile(manifest, 'utf8'))) await rm(join(OUT, f), { force: true })
const written = []
const put = async (rel, text) => { await mkdir(dirname(join(OUT, rel)), { recursive: true }); await writeFile(join(OUT, rel), text); written.push(rel) }
for (const p of pages) await put(p.path.slice('/nicety/'.length) + 'index.html', p.html)
await put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
  ...pages.filter((p) => p.listed).map((p) => p.path), '/nicety/privacy/', '/nicety/support/',
].map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`)
await writeFile(manifest, JSON.stringify(written))
await writeFile(join(HERE, '.posters.json'), JSON.stringify(posters))
console.log(`Nicety: ${pages.length} pages (${books.size} Books, ${[...books.values()].reduce((n, b) => n + b.passages.length, 0)} passages, ${writers.size} writers).`)
