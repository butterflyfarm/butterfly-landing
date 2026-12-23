// Nicety's website: every page of /nicety/ written as plain HTML from the data in nicety/data (format: FORMAT.md
// there; brought in by nicety/assets.sh). Run at each build (package.json) into public/nicety; what it writes is
// listed in public/nicety/.generated.json, so a page that has gone is taken away at the next run.
//
//   node nicety/build.mjs
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { HEAD as ENGLISH, both } from './english.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
// The pages are made twice, in American and in British English, and written as one (english.mjs): the run that writes
// them first has another make the British ones and hand them over in a file (NICETY_BRITISH).
const BRITISH = !!process.env.NICETY_BRITISH
const DATA = join(HERE, BRITISH ? 'data/british' : 'data')
const NOW = +(process.env.NICETY_NOW ?? Date.now())
const OUT = resolve(HERE, '../public/nicety')
const SITE = 'https://butterfly.farm'
// The same pages at two addresses. As written here they stand under butterfly.farm/nicety/; with NICETY_AT=ink they are
// written for the root of nicety.ink instead, whole, into dist-nicety/ (served by nicety/ink/): every address in what
// is written loses its /nicety, and nothing else differs but the link to the studio and the default share picture.
const INK = process.env.NICETY_AT === 'ink'
const DEST = INK ? resolve(HERE, '../dist-nicety') : OUT
const STUDIO = INK ? `${SITE}/` : '/'
const addressed = (text) => !INK ? text : text.replaceAll('butterfly.farm/nicety/', 'nicety.ink/').replace(/(?<![\w.-])\/nicety\//g, '/')

/** The app's two stores: the App Store (iPhone) and Google Play (Android). Until the app is in a store, its address
 *  here is null; with neither, every invitation says the app is coming and opens /nicety/app/.
 *  `url`: the App Store address, with App Store Connect's campaign values (`pt` the provider, `ct` named by the place
 *  the link stands), which count installs from the site and track nobody on it. `play`: the Google Play address. */
const STORE = { url: null, pt: null, play: null }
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
const allPublished = shelf.books.every((b) => b.published)

// ---------------------------------------------------------------- text

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The data's markup, *italic* (and _italic_, as some of the texts write it), as HTML. `forms`: the taught word's forms to mark. `stage`: bracketed spans are
 *  stage directions (italic, the brackets upright). */
function rich(text, { forms, stage, sheet } = {}) {
  let s = text
  if (stage) s = s.replace(/\[([^\]]+)\]/g, '[\u0003$1\u0004]')
  if (forms?.length) {
    const any = [...forms].sort((a, b) => b.length - a.length).map(escRe).join('|')
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${any})(?![\\p{L}\\p{N}])`, 'giu'), '\u0001$1\u0002')
  }
  return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(UNDER, '$1<em>$2</em>').replace(UNDER_IN, '<em>$1</em>')
    .replaceAll('\u0001', sheet ? '<mark><button type="button" popovertarget="word-sheet">' : '<mark>').replaceAll('\u0002', sheet ? '</button></mark>' : '</mark>').replaceAll('\u0003', '<i class="sd">').replaceAll('\u0004', '</i>')
}
const UNDER = /(^|[^\p{L}\p{N}_])_(?=\S)([^_\n]+?)(?<=\S)_/gu, UNDER_IN = /(?<=\p{L})_(\p{L}+)_(?![\p{L}\p{N}_])/gu // Par_don_
const plain = (s) => s.replace(/\*([^*]+)\*/g, '$1').replace(UNDER, '$1$2').replace(UNDER_IN, '$1')
const paragraphs = (text, cls = '') => text.split(/\n{2,}/).map((p) => `<p${cls ? ` class="${cls}"` : ''}>${rich(p)}</p>`).join('\n')
/** An opening quotation mark hangs in the margin, as on the app's page. */
const hang = (html) => html.replace(/^([“‘])/, '<span class="hq">$1</span>')
/** A writer's published Books, oldest first. */
const publishedBy = (w) => w.books.map((id) => shelf.books.find((b) => b.id === id)).filter((b) => b?.published).sort((a, b) => a.year - b.year)
/** The year a writer was born, from their dates (1775–1817, c. 428–348 BC, c. 4 BC–AD 65); where they have none, the
 *  year of their first Book, marked about. */
function bornOf(w) {
  const m = /^(c\. )?(\d+)( BC)?/.exec(w.dates ?? '')
  // BC at the end of the dates belongs to both years (c. 428–348 BC), unless the second is AD (c. 4 BC–AD 65)
  const bc = m && (m[3] || (/BC$/.test(w.dates) && !/AD/.test(w.dates)))
  if (m) return { year: bc ? -m[2] : +m[2], text: `${m[1] ?? ''}${m[2]}${bc ? ' BC' : ''}` }
  const y = publishedBy(w)[0].year
  return { year: y, text: `c. ${y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : y}` }
}

/** A short quotation set in a line of its own: its paragraphs (a blank line between them in the text) set a little
 *  apart, as spans, and the lines of verse within one kept close. */
const paras = (text, set) => {
  const p = text.trim().split(/\n{2,}/).map((b) => b.split('\n').map((x) => set(x.trim())).join('<br>'))
  return p.length > 1 ? p.map((x) => `<span class="para">${x}</span>`).join('') : p[0]
}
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
  const s = p.opening_is_verse ? whole.split('\n')[0].trim() : (whole.match(new RegExp(`^.{12,}?${NOT_SHORT}[.!?…]["”’]?(?=\\s|$)`))?.[0] ?? whole)
  return closed(s.replace(/[,;:—]$/, ''))
}
/** A full stop after one of these ends no sentence: nor after an initial (a question after one may). */
const NOT_SHORT = String.raw`(?<!\b(?:Mr|Mrs|Ms|Dr|St|Messrs|Mme|Mlle|M|Esq|Col|Capt|Rev|Hon|vs|etc|i\.e|e\.g))(?!(?<=\b[A-HJ-Z])\.)`
/** Close a quotation left open, so the line reads as a line. */
const closed = (s) => (s.match(/“/g)?.length ?? 0) > (s.match(/”/g)?.length ?? 0) ? s + '”' : s

/** A passage's line for a contents list or a title: the sentence, or the line of verse, that holds the word it
 *  teaches, in the Book's own words, cut to about `n` characters at a pause where it is longer (“…” marks a cut). The
 *  opening serves where it holds the word already, or where nicety/openings.json keeps it as a line readers know. */
const KEEP = new Set(JSON.parse(await readFile(join(HERE, 'openings.json'), 'utf8')).keep.map((k) => k.code))
const holds = (p) => new RegExp(`(?<![\\p{L}])(?:${p.marked.map((m) => plain(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'iu')
const excerpt = (p, n = 120) => excerptOf(p, n).replace(/_/g, '')
function excerptOf(p, n) {
  const word = holds(p), first = opening(p)
  if (KEEP.has(p.code)) return closed(clip(first.split('\n')[0].replace(/[,;:—]$/, ''), n))
  if (word.test(first) && first.length <= n && !hasVerse(p.text)) return first.replace(/\s*\n\s*/g, ' / ')
  const raw = p.turns?.length ? p.turns.map((t) => t.body).find((t) => word.test(plain(t))) ?? p.text : p.text
  const block = plain(raw).split(/\n\s*\n/).find((t) => word.test(t)) ?? plain(raw)
  let s
  if (hasVerse(p.text)) {
    // a line of verse, with the next where it runs on into it, or the one before where it is a scrap of a line
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean), k = lines.findIndex((l) => word.test(l))
    s = lines[k] ?? first
    const join = (a, b) => a + (/^\p{Ll}/u.test(b) ? ' ' : ' / ') + b // a line too long for its page runs on in small letters
    const add = (l) => l && s.length + l.length + 3 <= n
    if (k >= 0 && !/[.!?;:]["”’)]*$/.test(s) && add(lines[k + 1])) s = join(s, lines[k + 1])
    else if (k > 0 && (lines[k].length < 34 || /^\p{Ll}/u.test(s)) && !/[.!?]["”’)]*$/.test(lines[k - 1]) && add(lines[k - 1])) s = join(lines[k - 1], s)
  }
  else {
    const flat = block.replace(/\s*\n\s*/g, ' ').trim()
    s = flat.match(new RegExp(`.+?(?:${NOT_SHORT}[.!?…]["”’)]*(?=\\s+["“‘(]?\\p{Lu}|\\s*$)|$)`, 'gu'))?.map((t) => t.trim()).find((t) => word.test(t)) ?? flat
  }
  const m = word.exec(s); if (!m) return closed(clip(first, n))
  let from = 0, to = s.length
  if (s.length > n) {
    // as much as fits about the word, from a pause to a pause; failing that, between words
    const pauses = [0, ...[...s.matchAll(/[,;:—]["”’]?\s*/g)].map((x) => x.index + x[0].length), s.length]
    // the best stretch is long, begins or ends where the sentence does, and does not open on the word itself
    const worth = (a, b) => b - a + (a === 0 ? 45 : 0) + (b === s.length ? 35 : 0) - (a > 0 && m.index - a < 14 ? 60 : 0)
    let best = null
    for (const a of pauses) for (const b of pauses) if (a <= m.index && b >= m.index + m[0].length && b - a <= n && (!best || worth(a, b) > worth(...best))) best = [a, b]
    if (!best || best[1] - best[0] < Math.min(28, n / 2)) {
      const a = Math.max(0, m.index - Math.round(n * 0.55)), x = a ? s.indexOf(' ', a) + 1 : 0, y = x + n >= s.length ? s.length : s.lastIndexOf(' ', x + n)
      best = [Math.min(x, m.index), Math.max(y, m.index + m[0].length)]
    }
    ;[from, to] = best
  }
  let t = s.slice(from, to).trim()
  if (to < s.length) t = t.replace(/[,;:—\s]+$/, '') + '…'; else t = t.replace(/[,;:—]$/, '')
  if (from > 0 && !t.startsWith('…')) t = '…' + t
  const opens = (t.match(/“/g)?.length ?? 0), closes = (t.match(/”/g)?.length ?? 0)
  return closes > opens ? '“' + t : closed(t)
}

const titleDate = (b) => b.date ?? (b.year ? String(b.year) : '')
const clip = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:—]$/, '') + '…'
const firstSentence = (s) => plain(s).match(new RegExp(`^.+?${NOT_SHORT}[.!?]["”’)]?(?=\\s|$)`))?.[0] ?? plain(s)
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
  // The lamp's light on the cloth (books.css draws it): how far the cloth is lit near the lamp and dimmed far from it.
  // One of the two helps the cloth's lettering and the other costs it: the one that costs is held to what the
  // lettering can bear, and the softer lettering is taken nearer the full where it must be.
  for (const [name, l, night] of [['light', light, false], ['dark', dark, true]]) {
    const pale = l.on === WALNUT // dark words on a pale cloth: light helps, shade costs
    let lit = pale ? 0.32 : night ? 0.07 : 0.1, dimmed = pale ? 0.14 : night ? 0.4 : 0.28, soft = 0.18
    const reads = (c) => contrast(c, mix(l.hall, '#FFFFFF', lit)) >= 4.5 && contrast(c, mix(l.hall, '#000000', dimmed)) >= 4.5
    while (!reads(l.on) && (pale ? dimmed : lit) > 0) { if (pale) dimmed = Math.max(0, dimmed - 0.02); else lit = Math.max(0, lit - 0.02) }
    while (soft > 0 && !reads(mix(l.on, l.hall, soft))) soft = Math.max(0, soft - 0.03)
    Object.assign(l, { onsoft: mix(l.on, l.hall, soft), lit: +lit.toFixed(2), dimmed: +dimmed.toFixed(2) })
    for (const k of ['ink', 'soft', 'faint', 'accent']) if (contrast(l[k], l.paper) < 4.5) throw new Error(`Contrast: ${id} ${name} ${k} reads ${contrast(l[k], l.paper).toFixed(2)} on its paper`)
    for (const k of ['on', 'onsoft']) for (const c of [l.hall, mix(l.hall, '#FFFFFF', l.lit), mix(l.hall, '#000000', l.dimmed)]) if (contrast(l[k], c) < 4.5) throw new Error(`Contrast: ${id} ${name} ${k} reads ${contrast(l[k], c).toFixed(2)} on its cloth in the lamp's light`)
  }
  return { light, dark, css: `<style>:root{${vars(light)}}@media (prefers-color-scheme:dark){:root{${vars(dark)}}}</style>` }
}
/** The room's own colours are in books.css; here for the browser's own chrome. */
const ROOM = { light: { paper: '#F3ECDD' }, dark: { paper: '#19130F' } }

// ---------------------------------------------------------------- the frame of every page

const assetHash = async (name) => createHash('sha1').update(addressed(await readFile(join(OUT, name), 'utf8'))).digest('hex').slice(0, 8)
const CSS = `/nicety/books.css?v=${await assetHash('books.css')}`
const JS = `/nicety/books.js?v=${await assetHash('books.js')}`
/** The arriving page's half of a change of page, in the head since it must be heard before the page is first drawn:
 *  a leaf comes in from the side it was turned from, and a Book put back goes to its own place on the shelf. A change
 *  the browser skips (the page is hidden, or drawn already) is let go quietly. */
const REVEAL = `<script>addEventListener('pagereveal',function(e){var v=e.viewTransition,q=function(){};if(v){v.ready.catch(q);v.finished.catch(q);v.updateCallbackDone.catch(q)}var f=window.navigation&&navigation.activation&&navigation.activation.from;if(!e.viewTransition||!f)return;var at=function(r){var l=document.querySelector('link[rel='+r+']');return l&&l.href===f.url};if(at('prev'))e.viewTransition.types.add('onward');else if(at('next'))e.viewTransition.types.add('back');else{var a=[].find.call(document.querySelectorAll('a.bk[href="'+new URL(f.url).pathname+'"] img'),function(i){var r=i.getBoundingClientRect();return i.offsetParent&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth});if(a){var c=function(){a.style.viewTransitionName=''};a.style.viewTransitionName='cover';e.viewTransition.finished.then(c,c)}}})</script>`
/** The cuts of the typefaces a page shows first, fetched at once so its words are set in them from the start. */
const FACES = { all: ['Newsreader-N16-400', 'Newsreader-N24-400i', 'NicetySans-600'], shelf: ['Newsreader-N72-380'], library: ['Newsreader-N72-380'], title: ['Newsreader-N72-380'], leaf: ['Newsreader-N16-560'], app: ['Newsreader-N72-380'], 'writer-page': ['Newsreader-N48-400'] }

const LIVE = Boolean(STORE.url || STORE.play)
const appleHref = (ct) => `${STORE.url}?${STORE.pt ? `pt=${STORE.pt}&` : ''}ct=${ct}&mt=8`
/** Where an invitation in a sentence leads: the one store there is, or the app's page, which has both. */
const storeHref = (ct) => STORE.url && !STORE.play ? appleHref(ct) : STORE.play && !STORE.url ? STORE.play : '/nicety/app/'
/** The way to the app from a panel: a link to each store it is in, or the word that it is coming. */
const stores = (ct, cls = '') => LIVE
  ? [STORE.url && `<a${cls} href="${appleHref(ct)}">${STORE.play ? 'App Store' : 'Get it on the App Store'}</a>`, STORE.play && `<a${cls} href="${STORE.play}">${STORE.url ? 'Google Play' : 'Get it on Google Play'}</a>`].filter(Boolean).join(' ')
  : null
const SOON = 'Coming soon for iPhone and Android'
/** The words of an invitation: what it offers where the app can be had, and what it says until then. */
// what the app has that this site does not, said the same way wherever the app is mentioned
const ADDS = 'a hundred lessons, a notebook for what you save, and quizzes. You can also browse the words by topic'
const invite = (ct, live, soon = live) => `<a href="${storeHref(ct)}">${LIVE ? live : soon}</a>`

const SHAPES = { covers: { w: 720, h: 900, widths: [360, 720] }, writers: { w: 400, h: 500, widths: [400] } }
function picture(kind, id, { alt = '', sizes, eager = false, cls = '' }) {
  const base = `/nicety/img/${kind}/${id}`, shape = SHAPES[kind]
  return `<picture><source type="image/avif" srcset="${shape.widths.map((w) => `${base}-${w}.avif ${w}w`).join(', ')}" sizes="${sizes}">`
    + `<img src="${base}.jpg" width="${shape.w}" height="${shape.h}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''}`
    + `${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}></picture>`
}
/** A writer's portrait in its frame; where none is cleared, a plain plate with their initial. */
/** A print from Nicety's own hand, on its card: decoration, so a screen reader passes it by. */
const print = (name, cls = '', sizes = '(min-width: 37em) 13em, 9em', lazy = false) => `<span class="print${cls}" aria-hidden="true"><picture><source type="image/avif" srcset="/nicety/img/prints/${name}-240.avif 240w, /nicety/img/prints/${name}-480.avif 480w" sizes="${sizes}"><img src="/nicety/img/prints/${name}.jpg" width="480" height="480" alt=""${lazy ? ' loading="lazy" decoding="async"' : ''}></picture></span>`
function portrait(id, name, opts, cls = '') {
  const inside = existsSync(join(OUT, 'img/writers', `${id}.jpg`)) ? picture('writers', id, opts)
    : `<span class="plate-initial"${opts.alt ? ` role="img" aria-label="${esc(opts.alt)}"` : ' aria-hidden="true"'}>${esc(name[0])}</span>`
  return `<span class="frame${cls}">${inside}</span>`
}

// Safari's own banner, Get or Open, where a link from the app may land: a Book, a passage, a friend's key (the app opens
// these itself where it is installed: nicety/ink/well-known/apple-app-site-association)
const APP_STORE_ID = '6835113201'
/** the picture a friend's invitation shows in a chat, 1200 by 630 (nicety/invitation.mjs): a new name when it is redrawn */
const READ_WITH_ME = '/nicety/img/read-with-me.jpg'
function page({ path, title, description, world, kind, head = '', early = '', main, image, noindex = false, canonical = path, stage, imageAlt, banner = kind === 'title' || kind === 'leaf' }) {
  const url = SITE + canonical
  const paper = stage ? { light: { paper: stage }, dark: { paper: stage } } : world ?? ROOM
  return `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
${ENGLISH}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}${banner ? `\n<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}">` : ''}
${kind === 'leaf' ? `<script>try{var z=+localStorage.getItem('nicety-text');if(z>=0.8&&z<=1.6)document.documentElement.style.setProperty('--z',z)}catch(e){}</script>
` : ''}<meta name="theme-color" content="${(kind !== 'leaf' && paper.light.hall) || paper.light.paper}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${(kind !== 'leaf' && paper.dark.hall) || paper.dark.paper}" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="${kind === 'leaf' ? 'article' : 'website'}">
<meta property="og:site_name" content="Nicety">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image ?? `/nicety/img/link-preview${INK ? '-ink' : ''}.jpg`}">${imageAlt ? `\n<meta property="og:image:alt" content="${esc(imageAlt.replace(/\s*\n\s*/g, ' '))}">` : ''}${image && !image.includes('/posters/') && image !== READ_WITH_ME ? '' : '\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">'}
<meta name="twitter:card" content="${image && !image.includes('/posters/') && image !== READ_WITH_ME ? 'summary' : 'summary_large_image'}">
<link rel="icon" type="image/png" href="/nicety/img/icon-book.png">
<link rel="apple-touch-icon" href="/nicety/img/icon-book.png">
${early}${[...FACES.all, ...(FACES[kind] ?? [])].map((f) => `<link rel="preload" as="font" type="font/woff2" href="/nicety/fonts/${f}.woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="${CSS}">
${world ? world.css : ''}${head}
${REVEAL}
<script type="speculationrules">{"prefetch":[{"where":{"href_matches":"/nicety/*"},"eagerness":"moderate"}]}</script>
<script src="${JS}" defer></script>
</head>
<body class="${world ? 'world' : 'room'} k-${kind}">
<a class="skip" href="#main">Skip to the reading</a>
<header class="top">
<a class="wordmark" href="/nicety/" aria-label="Nicety: the shelf">nicety.</a>
<nav aria-label="Nicety"><a href="/nicety/"${kind === 'shelf' ? ' aria-current="page"' : ''}>Read online</a><a href="/nicety/app/"${kind === 'app' ? ' aria-current="page"' : ''}>More in the app</a></nav>
</header>
<main id="main">
${main}
</main>
<footer class="foot">
<div class="strip" aria-hidden="true"></div>
<nav aria-label="More">
<a href="/nicety/">Read online</a><a href="/nicety/writers/">Writers</a><a href="/nicety/app/">The app</a><a href="/nicety/privacy/">Privacy</a><a href="/nicety/support/">Support</a>
</nav>
<div class="english"><p class="set" role="group" aria-label="English"><button type="button" data-set="american" aria-pressed="true">American</button> <span aria-hidden="true">·</span> <button type="button" data-set="british" aria-pressed="false">British</button></p>
<p>Quotations keep their original wording.</p></div>
<p>© 2026 <a href="${STUDIO}">Butterfly Farm Studio</a> Limited</p>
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

/** The line a Book is shown by on the shelf: Nicety's choice (`line` in shelf.json), quoted from one passage, with
 *  the word that passage teaches marked in it. The lines are there for their words, and Nicety chooses them so;
 *  a Book whose line holds no taught word is one Nicety has let stand (the build names it), and it is kept out of
 *  the bands. `band`: its rank among the strongest, for the bands. */
function lineOf(s) {
  const b = s.published && s.line && books.get(s.id), p = b && b.passages.find((x) => x.code === s.line.code)
  if (!p) return null
  const lines = s.line.text.replace(/_([^_]+)_/g, '*$1*').trim().split(/\n+/)
  const html = lines.map((l) => rich(l.trim(), { forms: p.marked })).join(lines.length > 1 ? '<br>' : ' ')
  const worded = html.includes('<mark>')
  if (!worded) console.log(`Nicety: the shelf's line for ${s.id} holds no taught word.`)
  return { code: p.code, band: worded ? s.line.band ?? null : null, worded, length: s.line.text.length, html }
}
const kOf = (id) => `k${shelf.books.findIndex((b) => b.id === id)}`

/** Today's passage (data/today.json, the app's own calendar: the same passage on the same day in both). The day turns
 *  at one hour UTC for every visitor, whatever their time zone. The shelf's page carries the next DAYS_HELD days, so
 *  that the passage is there at once; a page built longer ago than that asks for the day's hundred (today/<n>.json). */
const calendar = JSON.parse(await readFile(join(HERE, 'data/today.json'), 'utf8'))
const DAYS_HELD = 120, DAYS_A_FILE = 100
const bookAt = new Map(shelf.books.map((b, i) => [b.id, i]))
/** A day as the page holds it: its Book's place on the shelf, the passage's code, its line, how large it is set, and
 *  the word the passage teaches (for the feed, as the line may not hold it). */
const dayRows = calendar.days.map((at) => {
  const l = calendar.lines[at], i = bookAt.get(l.book)
  const leaf = books.get(l.book)?.passages.find((p) => p.code === l.code)
  if (!leaf) throw new Error(`Today's passage ${l.book}/${l.code} has no page`)
  const lines = l.text.trim().split(/\n+/).map((x) => x.trim()), longest = Math.max(...lines.map((x) => x.length))
  return [i, l.code, paras(l.text, (x) => rich(x, { forms: l.mark })), l.text.length > 190 ? 2 : l.text.length > 120 || (lines.length > 1 && longest > 32) ? 1 : 0, (leaf.words.find((w) => w.lead) ?? leaf.words[0]).word]
})
const firstHeld = Math.floor((NOW - calendar.turns_at_utc_hour * 36e5) / 864e5) - calendar.first - 1 // a day back, for a slow clock
const placeOf = (n) => ((n % dayRows.length) + dayRows.length) % dayRows.length
const held = Array.from({ length: DAYS_HELD }, (_, k) => dayRows[placeOf(firstHeld + k)].slice(0, 4)) // the word is the feed's
/** The visitor's day, as a place in the calendar, for the page's scripts. */
const DAY_NOW = `Math.floor((Date.now()-${calendar.turns_at_utc_hour}*36e5)/864e5)-${calendar.first}`
/** Set out on its Book's cloth: its line, its cover and the way in (the day it is for stands above, in the card's head). Written as a function that stands alone, because
 *  the shelf's page carries it too. `b`: the Book's id, title and writer; `r`: a row of dayRows. */
const TODAY = (b, r) => `<blockquote class="len${r[3]}"><a href="/nicety/books/${b[0]}/${r[1]}/">${r[2]}</a></blockquote>
<div class="today-book">
<a class="bk" href="/nicety/books/${b[0]}/"><span class="stand"><picture><source type="image/avif" srcset="/nicety/img/covers/${b[0]}-360.avif 360w, /nicety/img/covers/${b[0]}-720.avif 720w" sizes="9em"><img src="/nicety/img/covers/${b[0]}.jpg" width="720" height="900" alt="" fetchpriority="high"></picture></span><span class="sr">${b[1]}, by ${b[2]}</span></a>
<p><cite>${b[1]}</cite> <span class="w">${b[2]}</span> <a class="pill" href="/nicety/books/${b[0]}/${r[1]}/">Read this passage</a></p>
</div>`

/** How the spines stand by color: around the wheel from red, the grays and creams last, light to dark. */
function hueOrder(list) {
  const hsl = (c) => { const [r, g, b] = channels(c).map((v) => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
    if (!d) return [0, 0, l]
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return [h * 60, d / (1 - Math.abs(2 * l - 1)), l] }
  const key = (b) => { const [h, s, l] = hsl(b.color); return s < 0.16 || l > 0.9 || l < 0.12 ? [1, -l] : [0, (h + 20) % 360] }
  return [...list].sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] })
}

/** The line each Book is known by, where it has one: a writer's page sets one large. */
const shelves = { lines: new Map(shelf.books.map((b) => [b.id, lineOf(b)]).filter(([, l]) => l)) }

// ---------------------------------------------------------------- the Library
// Every way to a Book under one bar: a search, the shelves, and three views of the hundred, one shown at a time.
//   The shelf: a ledge for each of the app's shelves, by form (novels, plays, poetry…; 23 Dec 2026, as the app has
//     them), a print of things from its Books at its head (nicety/moods/), and the Books stood on it face out in the
//     order the app gives (`books` of each shelf in shelf.json, its first three chosen by hand), moved along by a
//     finger, the wheel or its arrows.
//   The line of years, as the app hangs it (lib/book-timeline.ts there): the covers, newest at the head, turn about to
//     left and right of a brass line that carries the years; or the writers' portraits at the years they were born.
//   Find: the titles, or the writers with their Books, in the order of the alphabet, narrowed by what is typed: as
//     the app finds (lib/library-views.ts, finds), a word beginning a title's or writer's word, or from its fourth
//     letter a word of the kinds of book it is (`finds` in shelf.json: *mystery*, *love story*).
// What is typed puts the Books (and writers) that answer it in a list under the bar, in place of
// the view. Without the script the three views stand one after another.
// The home page carries the Library below today's passage; /books/ and /writers/ carry it alone, /writers/ opened at
// its writers' line.
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase()
const findable = (s) => ` ${fold(s).replace(/[^\p{L}\p{N}']+/gu, ' ').trim()}`
const sortOf = (w) => shelf.books.find((b) => w.books.includes(b.id))?.writer_sort ?? w.name
/** A Book's year as the line has it, as the app has it: 1813, c. 1600, AD 180, c. 725 BC. */
const lineYear = (b) => { const era = b.year < 0 ? `${-b.year} BC` : b.year < 1000 ? `AD ${b.year}` : String(b.year); return b.year < 0 || /^c\. /.test(b.date ?? '') ? `c. ${era}` : era }
const LIB = (() => {
  const named = [...writers.values()].map((w) => ({ w, born: bornOf(w), books: w.books.filter((id) => bookAt.has(id)) })).filter((x) => x.books.length)
  const born = [...named].sort((a, b) => a.born.year - b.born.year)
  return { eldest: born[0].w.name, youngest: born.at(-1).w.name, named, moods: shelf.tags.map((t) => ({ ...t, books: t.books.map((id) => shelf.books.find((b) => b.id === id)).filter(Boolean) })) }
})()
function library({ view = 'shelf', line = 'books', top = 'h2' } = {}) {
  const { named, moods } = LIB
  const dateOf = (b) => titleDate(b) || ''
  const press = (on) => `aria-pressed="${on}"`
  // the shelf: a row of covers for each of the app's shelves
  const cover = (b) => { const label = esc(`${b.title}, ${b.writer}`); const hash = [...b.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7); return `<li class="${kOf(b.id)}" style="--s:${(0.92 + (hash % 9) / 100).toFixed(2)}">${b.published ? `<a href="/nicety/books/${b.id}/" aria-label="${label}">` : `<span class="soon" role="img" aria-label="${label}">`}<span class="mc">${picture('covers', b.id, { sizes: '(min-width: 56em) 9.5rem, 6.5rem' })}</span>${b.published ? '</a>' : '</span>'}</li>` }
  const rows = moods.map((m) => `<section class="mood-row" aria-labelledby="mood-${m.id}">
<div class="mood-head"><h4 id="mood-${m.id}">${esc(m.title)}</h4><span class="mood-n">${count(m.books.length, 'Book')}</span><span class="mood-go" hidden><button type="button" data-go="-1" aria-label="Back along ${esc(m.title)}">‹</button><button type="button" data-go="1" aria-label="On along ${esc(m.title)}">›</button></span></div>
<ol class="covers"><li class="mood-print" aria-hidden="true"><span><picture><source type="image/avif" srcset="/nicety/img/moods/${m.id}-240.avif 240w, /nicety/img/moods/${m.id}-480.avif 480w" sizes="(min-width: 56em) 8rem, 5.5rem"><img src="/nicety/img/moods/${m.id}.jpg" width="480" height="480" alt="" loading="lazy" decoding="async"></picture></span></li>${m.books.map(cover).join('')}</ol>
<div class="ledge" aria-hidden="true"></div>
</section>`).join('\n')
  // the line: every Book (or writer) as a picture with its year; the script hangs them as the app does
  const books = [...shelf.books].sort((a, b) => b.year - a.year || bookAt.get(a.id) - bookAt.get(b.id)).map((b) => {
    const label = `${b.title}, ${b.writer}, ${lineYear(b)}`
    const cover = `<picture><source type="image/avif" srcset="/nicety/img/covers/${b.id}-360.avif 360w, /nicety/img/covers/${b.id}-720.avif 720w" sizes="9rem"><img src="/nicety/img/covers/${b.id}.jpg" width="720" height="900" alt="" loading="lazy" decoding="async"></picture>`
    return `<li class="${kOf(b.id)}" data-year="${b.year}" data-at="${esc(lineYear(b))}">${b.published ? `<a href="/nicety/books/${b.id}/" aria-label="${esc(label)}">${cover}</a>` : `<span role="img" aria-label="${esc(label)}">${cover}</span>`}<span class="tl-say" aria-hidden="true"><cite>${esc(b.title)}</cite> ${esc(lineYear(b))}</span></li>`
  }).join('\n')
  const faces = [...named].sort((a, b) => b.born.year - a.born.year || fold(sortOf(a.w)).localeCompare(fold(sortOf(b.w)))).map(({ w, born }) => {
    const face = existsSync(join(OUT, 'img/writers', `${w.id}.jpg`)) ? picture('writers', w.id, { sizes: '9rem' }) : `<span class="plate-initial">${esc(w.name[0])}</span>`
    return `<li data-year="${born.year}" data-at="${esc(born.text)}"><a href="/nicety/writers/${w.id}/" aria-label="${esc(`${w.name}${w.dates ? `, ${w.dates}` : ''}`)}">${face}<span class="tl-name" aria-hidden="true">${esc(w.name)}</span></a><span class="tl-say" aria-hidden="true">${esc(born.text)}</span></li>`
  }).join('\n')
  const W = line === 'writers'
  // A to Z: the titles (their articles set aside), or the writers by surname with their Books under them, all at once
  const key = (s) => fold(s).replace(/^(the|an|a) /, '').replace(/^[^\p{L}\p{N}]+/u, '')
  const titled = (b) => b.published ? `<a href="/nicety/books/${b.id}/"><cite>${esc(b.title)}</cite></a>` : `<cite>${esc(b.title)}</cite>`
  const alphabet = (id, entries) => {
    const groups = new Map()
    for (const e of [...entries].sort((a, b) => a.k.localeCompare(b.k))) { const l = e.k[0].toUpperCase(); groups.set(l, [...(groups.get(l) ?? []), e]) }
    return `<nav class="az" aria-label="By letter">${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => groups.has(l) ? `<a href="#ix-${id}-${l}">${l}</a>` : `<span>${l}</span>`).join('')}</nav>
<div class="ix-cols">
${[...groups].map(([l, es]) => `<div class="ix-l" id="ix-${id}-${l}"><h4 aria-hidden="true">${l}</h4><ul class="rows">${es.map((e) => e.html).join('')}</ul></div>`).join('\n')}
</div>`
  }
  // each a row as the search's are: the cover (or the face), the title (or the name), and who and when
  const thumb = (kind, id) => `<img src="/nicety/img/${kind}/${id}-${kind === 'covers' ? 360 : 400}.avif" width="${kind === 'covers' ? 360 : 400}" height="${kind === 'covers' ? 450 : 500}" alt="" loading="lazy" decoding="async">`
  const rowOf = (href, pic, name, more) => `${href ? `<a href="${href}">` : '<span>'}${pic}<span class="fn">${name}</span><span class="fd">${more}</span>${href ? '</a>' : '</span>'}`
  const byTitle = alphabet('b', shelf.books.map((b) => ({ k: key(b.title), html: `<li data-b="${b.id}" data-find="${esc(findable(`${b.title} ${b.writer}`))}" data-kinds="${esc(findable(b.finds ?? ''))}">${rowOf(b.published && `/nicety/books/${b.id}/`, thumb('covers', b.id), `<cite>${esc(b.title)}</cite>`, `${esc(b.writer)}, ${esc(dateOf(b))}`)}</li>` })))
  const byWriter = alphabet('w', named.map(({ w, books: ids }) => ({ k: key(sortOf(w)), html: `<li class="who" data-w="${w.id}" data-find="${esc(findable(`${w.name} ${sortOf(w)} ${ids.map((id) => shelf.books.find((b) => b.id === id)?.title ?? '').join(' ')}`))}" data-kinds="${esc(findable(ids.map((id) => shelf.books.find((b) => b.id === id)?.finds ?? '').join(' ')))}">${rowOf(`/nicety/writers/${w.id}/`, existsSync(join(OUT, 'img/writers', `${w.id}.jpg`)) ? thumb('writers', w.id) : `<span class="wi" aria-hidden="true">${esc(w.name[0])}</span>`, esc(sortOf(w)), esc(w.dates ?? ''))}<ul class="ix-of">${ids.map((id) => shelf.books.find((b) => b.id === id)).filter(Boolean).sort((a, b) => a.year - b.year).map((b) => `<li>${titled(b)}</li>`).join('')}</ul></li>` })))
  const I = view === 'index' && line === 'writers'
  const VIEWS = [['shelf', 'Shelf'], ['time', 'Time'], ['index', 'Find']]
  return `<section class="library" id="shelves" aria-labelledby="lib-h" data-view="${view}">
<div class="lib-head"><${top} id="lib-h">The Library</${top}><p>${count(shelf.books.length, 'Book')} · ${named.length} writers</p></div>
<div class="lib-bar">
<nav class="lib-views" aria-label="The Library">${VIEWS.map(([id, t]) => `<a href="#lib-${id}" data-view="${id}">${t}</a>`).join('')}</nav>
</div>
<div class="lib-part" id="lib-shelf">
<h3 class="sr">Shelf</h3>
${rows}
</div>
<div class="lib-part tl" id="lib-time">
<div class="part-head"><h3 class="label">Time</h3><p class="tl-switch" role="group" aria-label="Time" hidden><button type="button" data-line="books" ${press(!W)}>By Book</button><button type="button" data-line="writers" ${press(W)}>By writer</button></p></div>
<div class="tl-wall">
<ol class="tl-books" aria-label="The Books, newest first"${W ? ' hidden' : ''}>
${books}
</ol>
<ol class="tl-writers" aria-label="The writers, by when they were born, the latest first"${W ? '' : ' hidden'}>
${faces}
</ol>
</div>
</div>
<div class="lib-part ix" id="lib-index">
<div class="part-head find-head"><h3 class="sr">Find</h3><p class="lib-find" hidden><label class="sr" for="find">A title, a writer or a kind of book</label><input id="find" type="search" placeholder="A title, a writer, a mystery" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><span class="lib-count" role="status"></span></p><p class="tl-switch ix-switch" role="group" aria-label="List" hidden><button type="button" data-list="books" ${press(!I)}>By Book</button><button type="button" data-list="writers" ${press(I)}>By writer</button></p></div>
<div class="ix-list" data-list="books"${I ? ' hidden' : ''}>
${byTitle}
</div>
<div class="ix-list" data-list="writers"${I ? '' : ' hidden'}>
${byWriter}
</div>
<p class="lib-none" hidden>No Book or writer by that name.</p>
</div>
</section>`
}

/** Today's cover is asked for before the stylesheet: the page learns which it is only from the day, and a script
 *  further down would wait for the stylesheet before asking. */
function todayFirst() {
  return `<script>(function(){var D=${JSON.stringify(held.map((r) => shelf.books[r[0]].id))},d=D[${DAY_NOW}-(${firstHeld})];if(!d)return;var b='/nicety/img/covers/'+d,l=document.createElement('link');l.rel='preload';l.as='image';l.type='image/avif';l.imageSrcset=b+'-360.avif 360w, '+b+'-720.avif 720w';l.imageSizes='9em';l.fetchPriority='high';document.head.appendChild(l)})()</script>\n`
}

function shelfPage(notice = '') {
  const open = shelf.books.filter((b) => b.published)
  const list = (ids) => { const t = ids.map((b) => `<a href="/nicety/books/${b.id}/"><cite>${esc(b.title)}</cite></a>`); return t.length > 1 ? `${t.slice(0, -1).join(', ')} and ${t.at(-1)}` : t[0] }
    const named = shelf.books.map((b) => [b.id, esc(b.title), esc(b.writer)]), json = (x) => JSON.stringify(x).replace(/</g, '\\u003c')
  const first = held[1]
  // a line that also stands on a band further down gives the band's place up for the day
  // The card names a day by how far back it is (Yesterday’s passage, Two days ago), never by its date: the day turns at
  // the same moment everywhere, so a date would be a day out for much of the world for much of the day.
  // The past week's days are a step away (the arrows; a swipe or an arrow key on the card), and each day has its own
  // address (#2026-12-16) that can be sent, opens that day for as long as the calendar has run, and that the browser's
  // Back returns through. Later than today there is nothing to see. The die puts a passage from any day of the
  // calendar in the card, its lines chosen to stand alone; the day it is on is fetched only then. A day turned to
  // slides in the way it was turned, once its cover is ready, and the card grows or shrinks to it; a passage from the
  // die rises in place. None of it moves where the reader prefers no motion. The day's name and the controls stand
  // above the card, off it, and the first screen is set from its top, so a longer or shorter passage moves only the
  // card's foot: never the controls under the reader's finger. The shelves begin below the first screen, and a passage
  // too long for what is left of it is set a little smaller (to seven tenths at least), so the page does not grow.
  // On opening, and when the window changes width, the first screen is balanced about the day's passage as it then
  // stands; turning to another day moves nothing above the card's foot.
  const chevron = (d) => `<svg viewBox="0 0 10 16" aria-hidden="true"><path d="${d}"/></svg>`
  const today = `<section class="today-wrap" aria-labelledby="today-h">
<div class="today-head"><h2 id="today-h" class="label" aria-live="polite">Today’s passage</h2><p class="days" hidden><button type="button" class="die" aria-label="A passage at random"><svg viewBox="0 0 18 18" aria-hidden="true"><rect x="1.5" y="1.5" width="15" height="15" rx="3.5"/><circle cx="5.6" cy="5.6" r="1.3"/><circle cx="9" cy="9" r="1.3"/><circle cx="12.4" cy="12.4" r="1.3"/></svg></button><button type="button" data-step="-1" aria-label="An earlier day’s passage">${chevron('M7.5 1.5 1.5 8l6 6.5')}</button><button type="button" data-step="1" aria-label="A later day’s passage" aria-disabled="true">${chevron('M2.5 1.5 8.5 8l-6 6.5')}</button></p></div>
<div class="today k${first[0]}"><div class="today-day"><noscript>${TODAY(named[first[0]], first)}</noscript></div></div></section>
<script>(function(){var B=${json(named)},T=${json(held)},now=${DAY_NOW},lo=Math.max(0,now-7),L=${dayRows.length},F=${firstHeld},Z=${calendar.first},A=${DAYS_A_FILE},w=${TODAY.toString()},
W=document.currentScript.previousElementSibling,s=W.querySelector('.today'),head=W.querySelector('h2'),day=s.querySelector('.today-day'),nav=W.querySelector('.days'),die=nav.children[0],back=nav.children[1],on=nav.children[2],shown=null,chanced=false,aim=null,aimC=false,turn=0,files={},going=null,undo=null,
still=matchMedia('(prefers-reduced-motion: reduce)'),E='cubic-bezier(0.2, 0.8, 0.2, 1)'
function row(n){var r=T[n-F];if(r)return Promise.resolve(r);var m=(n%L+L)%L,k=Math.floor(m/A);files[k]=files[k]||fetch('/nicety/today/'+k+'.json').then(function(a){if(!a.ok)throw a;return a.json()}).catch(function(e){delete files[k];throw e});return files[k].then(function(a){return a[m%A]})}
function iso(n){return new Date((Z+n)*864e5).toISOString().slice(0,10)}
function name(n){var k=now-n;return k<1?'Today’s passage':k<2?'Yesterday’s passage':(['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'][k-2]||k)+' days ago'}
function asked(){var m=/^#(\\d{4}-\\d\\d-\\d\\d)$/.exec(location.hash),n=m?Math.round(Date.parse(m[1])/864e5)-Z:NaN;return n>=0&&n<now?n:now}
function fill(r){var d=document.createElement('div');d.className='today-day';d.innerHTML=w(B[r[0]],r)+'<style>.b-'+r[1]+'{display:none}</style>';return d}
function fit(){var q=day.querySelector('blockquote'),f=W.parentNode,c=getComputedStyle(f),room=parseFloat(c.minHeight);if(!q||!room)return;q.style.fontSize=''
var lim=f.getBoundingClientRect().top+room-parseFloat(c.paddingBottom),px=parseFloat(getComputedStyle(q).fontSize),k=px,least=Math.max(16,px*0.7)
while(s.getBoundingClientRect().bottom>lim+0.5&&k>least){k=Math.max(least,k*0.94);q.style.fontSize=k+'px'}}
function poise(){var f=W.parentNode,c;f.style.paddingTop='';c=getComputedStyle(f);var room=parseFloat(c.minHeight);if(!room)return
var free=f.getBoundingClientRect().top+room-parseFloat(c.paddingBottom)-Math.max(W.getBoundingClientRect().bottom,f.firstElementChild.getBoundingClientRect().bottom);if(free>1)f.style.paddingTop=parseFloat(c.paddingTop)+free/2+'px'}
function mark(n,r,label){shown=n;chanced=!!label;s.className='today k'+r[0];head.textContent=label||name(n);back.setAttribute('aria-disabled',chanced||n<=lo);on.setAttribute('aria-disabled',!chanced&&n>=now);fit()}
function held(o){var a=document.activeElement,q='a[href],button,[tabindex]';if(!a||!o.contains(a))return function(){};var i=Array.prototype.indexOf.call(o.querySelectorAll(q),a);return function(d){var t=d.querySelectorAll(q)[i]||d.querySelector(q);if(t)t.focus({preventScroll:true})}}
function put(n,r,label){if(going)going();var d=fill(r),k=held(day);day.replaceWith(d);day=d;k(d);mark(n,r,label)}
function turnTo(n,r,dir,label){if(going)going();if(still.matches||!s.animate)return put(n,r,label)
var d=fill(r),old=day,h0=s.getBoundingClientRect().height,x=dir*28,y=dir?0:12,live=[],over=false
function go(k){live.push(k);return k.finished}
function swap(){undo=null;if(day!==old)return;var k=held(old);d.removeAttribute('style');old.replaceWith(d);day=d;k(d);mark(n,r,label)}
function stop(){live.forEach(function(k){k.cancel()});live=[]}
going=function(){over=true;stop();swap();s.style.overflow='';going=null}
undo=function(){over=true;stop();if(day!==d)d.remove();s.style.overflow='';going=undo=null}
d.style.cssText='position:absolute;inset:0 0 auto;visibility:hidden;pointer-events:none';s.appendChild(d)
Promise.race([d.querySelector('img').decode().catch(function(){}),new Promise(function(f){setTimeout(f,600)})]).then(function(){if(over)return
return Promise.all([go(old.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translate('+-x+'px,'+-y/2+'px)'}],{duration:160,easing:'ease-in',fill:'forwards'})),go(head.animate([{opacity:1},{opacity:0}],{duration:120,fill:'forwards'}))]).then(function(){if(over)return
stop();swap();var h1=s.getBoundingClientRect().height;s.style.overflow='clip'
go(s.animate([{height:h0+'px'},{height:h1+'px'}],{duration:340,easing:E})).catch(function(){});go(head.animate([{opacity:0},{opacity:1}],{duration:260,easing:'ease-out'})).catch(function(){})
return go(d.animate([{opacity:0,transform:'translate('+x+'px,'+y+'px)'},{opacity:1,transform:'none'}],{duration:380,delay:40,easing:E,fill:'backwards'})).then(function(){if(!over){s.style.overflow='';going=null}})})}).catch(function(){})}
function addr(n,how){var u=n===now?location.pathname+location.search:'#'+iso(n);if(u!==(n===now?location.pathname+location.search+location.hash:location.hash))history[how](null,'',u)}
function show(n,how,dir){aim=n;aimC=false;var my=++turn;if(n===shown&&!chanced){if(undo)undo();if(how&&/^#\\d/.test(location.hash))addr(n,how);return}
row(n).then(function(r){if(my!==turn)return;dir==null?put(n,r):turnTo(n,r,dir);if(how)addr(n,how)},function(){if(my!==turn)return;aim=shown;aimC=chanced;if(n===now&&shown==null)put(n,T[(n%T.length+T.length)%T.length])})}
function step(k){if(aim==null)return;if(aimC)return k>0&&show(now,'pushState',1);var n=aim+k;if(n<=now&&(k>0||n>=lo))show(n,'pushState',k)}
function chance(){var c=((aim||0)%L+L)%L,m=Math.floor(Math.random()*(L-1)),my=++turn;if(m>=c)m++;aim=m;aimC=true
if(!still.matches&&die.animate)die.animate([{transform:'rotate(0)'},{transform:'rotate(1turn)'}],{duration:520,easing:E})
row(m).catch(function(){return T[Math.floor(Math.random()*T.length)]}).then(function(r){if(my!==turn)return;turnTo(m,r,0,'A passage at random');if(location.hash&&/^#\\d/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)})}
var r=T[now-F];if(r)put(now,r);show(asked());nav.hidden=false
function settle(){poise();fit()}settle()
var wide=innerWidth;addEventListener('resize',function(){if(innerWidth!==wide){wide=innerWidth;settle()}});if(document.fonts)document.fonts.ready.then(settle)
nav.addEventListener('click',function(e){var b=e.target.closest('button');if(b===die)chance();else if(b)step(+b.getAttribute('data-step'))})
W.addEventListener('keydown',function(e){if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.altKey&&!e.metaKey&&!e.ctrlKey){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}})
var x,y;s.addEventListener('touchstart',function(e){x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true})
s.addEventListener('touchend',function(e){var dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(dy))step(dx>0?-1:1)},{passive:true})
function back2(){if(/^#[^0-9]/.test(location.hash))return;var n=asked();show(n,null,n<aim?-1:1)}
addEventListener('popstate',back2);addEventListener('hashchange',back2)
function fresh(){var t=${DAY_NOW},was=now;if(t===now)return;now=t;lo=Math.max(0,now-7);if(shown===was&&!chanced&&!location.hash)show(now,null,1);else if(shown!=null&&!chanced){head.textContent=name(shown);back.setAttribute('aria-disabled',shown<=lo);on.setAttribute('aria-disabled',shown>=now)}}
document.addEventListener('visibilitychange',function(){if(!document.hidden)fresh()});addEventListener('pageshow',function(e){if(e.persisted)fresh()})})()</script>`
  return `${notice ? `<p class="notice" role="status">${print('gone', ' small', '6em')}<span>${notice}</span></p>` : ''}
<div class="front">
<div class="hero">
<h1><span class="long">${shelf.books.length === 100 ? 'A hundred' : shelf.books.length} classic Books and a</span><span class="short">A</span> finer vocabulary, one passage at a time.</h1>
<p>Each passage teaches a word worth knowing. Fine points show how words like <i>irony</i> and <i>sarcasm</i> differ.</p>
</div>
${today}
<a class="to-shelves" href="#shelves">Find a Book<svg viewBox="0 0 16 10" aria-hidden="true"><path d="M1.5 1.75 8 8.25l6.5-6.5"/></svg></a>
</div>
${allPublished ? '' : `<p class="shelf-note">Open to read now: ${list(open)}. The other ${shelf.books.length - open.length} are on their way.</p>`}
${library()}
${appBand}`
}
const appBand = `<aside class="app-band" aria-labelledby="app-h">
<img src="/nicety/img/icon-book.png" width="120" height="120" alt="" loading="lazy" decoding="async">
<div>
<h2 id="app-h" class="label">The Nicety app</h2>
<p>In the app, every passage is read aloud, and there are ${ADDS}.</p>
<p class="app-ways"><a class="pill" href="/nicety/app/">Try a lesson</a> ${stores('shelf') ?? `<span>${SOON}</span>`}</p>
</div>
</aside>`
/** Each Book's cloth, by its place in the shelf's list: for today's passage and the spines. At night the
 *  cloths laid out large (today's passage) are deepened, as a Book's own page is; a spine, like a cover,
 *  keeps its color. */
const shelfCss = () => {
  const large = new Set(dayRows.map((r) => shelf.books[r[0]].id))
  const of = (dark) => shelf.books.map((b, i) => { const l = hallLook(dark, b.color); return !dark || large.has(b.id) ? `${dark ? ':not(li)' : ''}.k${i}{--hall:${l.hall};--on:${l.on};--onsoft:${l.onsoft}}` : '' }).join('')
  return `<style>${of(false)}@media (prefers-color-scheme:dark){${of(true)}}</style>`
}

// ---------------------------------------------------------------- a Book

const bookImage = (id) => `/nicety/img/covers/${id}.jpg`
function byline(b) {
  const w = writers.has(b.writer.id) ? `<a href="/nicety/writers/${b.writer.id}/">${esc(b.writer.name)}</a>` : esc(b.writer.name)
  return `<p class="by"><i>by</i> <span class="caps">${w}</span></p>${b.translator ? `<p class="tr">translated by ${esc(b.translator)}</p>` : ''}`
}

function bookPage(b, notice = '') {
  const P = b.passages
  const parts = []
  for (const p of P) { if (parts.at(-1)?.part !== p.part) parts.push({ part: p.part, items: [] }); parts.at(-1).items.push(p) }
  const eachItsOwn = parts.length === P.length // a Book of sonnets: every passage is its own part
  const entry = (p) => `<li id="p-${p.code}"><a href="/nicety/books/${b.id}/${p.code}/"><span class="n">${p.number}</span><span class="o">${eachItsOwn && p.part ? `<span class="pt">${esc(p.part)}</span> ` : ''}${esc(excerpt(p))}</span><span class="wd">${esc(p.title)}</span></a></li>`
  const rows = (b.invitation ?? []).map((code) => P.find((p) => p.code === code)).filter(Boolean)
  const w = writers.get(b.writer.id)
  const date = titleDate(b)
  return `<article class="book">
<header class="hall">
${notice ? `<p class="notice" role="status">${print('gone', ' small', '6em')}<span>${notice}</span></p>` : ''}
<div class="cover">${picture('covers', b.id, { alt: `The cover of ${b.title}`, sizes: '(min-width: 52em) 24em, 72vw', eager: true })}</div>
<div class="title-page">
<h1>${esc(b.title)}</h1>
${byline(b)}
<p><a class="pill" href="/nicety/books/${b.id}/${P[0].code}/">Begin reading</a></p>
<p class="counts">${date ? `<span class="date">${esc(date)}</span> <span aria-hidden="true">·</span> ` : ''}<a href="#thread-h">${count(P.length, 'passage')}</a></p>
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
<h2 id="keep-h" class="label">From the app’s notebook</h2>
<ul>${rows.map((p) => `<li><span class="kw">${esc(p.words[0].word)}</span><span class="km">${rich(p.words[0].meaning)}</span><span class="kq">${paras(p.opening, (x) => rich(x))}</span></li>`).join('')}</ul>
<p>In ${invite('book', 'the Nicety app', 'the Nicety app')} you can save words like these and quiz yourself on them.${LIVE ? '' : ' Coming soon for iPhone and Android.'}</p>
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
<section class="whole" aria-labelledby="whole-h">
<h2 id="whole-h" class="label">The whole Book</h2>
${whole(b)}
</section>
${noteForm({ kind: 'book', id: b.id, title: b.title }, `About <cite>${esc(b.title)}</cite>.`)}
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
/** A paraphrase's lines; a line that is only one of the passage's speakers and a colon is that speaker. */
function paraphrase(text, said = []) {
  return text.replace(/^\n+|\s+$/g, '').split(/\n{2,}/).map((block) => `<p class="v">${block.split('\n').map((l) => /:$/.test(l) && said.includes(l.slice(0, -1)) ? `<span class="speaker">${esc(l.slice(0, -1))}</span>` : verseLine(l)).join('\n')}</p>`).join('\n')
}

/** A note to the studio, written on the page it is about: the app's *A note to us*, sent by the page's own script to
 *  Nicety's `sendNote` function (nicety/notes.config.json) and nowhere else, and only when Send is pressed. It is on
 *  the site once that function is live (`deployed`), or with NICETY_NOTES=1 to try it. `page` is what the note is
 *  about, as the function knows pages (`kind`, `id`, `title`), or null for a note about nothing in particular;
 *  `about` is the line that says so; `open` is the link that unfolds the form, or null for a form that stands open. */
const notes = JSON.parse(await readFile(join(HERE, 'notes.config.json'), 'utf8'))
const NOTES = notes.deployed || process.env.NICETY_NOTES === '1'
/** The whole Book, elsewhere: where to read it free online, and where to buy a printed copy (nicety/bookshop.json).
 *  `free` is each Book's address on a public library of texts (the first volume, where there are several). The Amazon
 *  link goes to one chosen edition where `asin` names it, and otherwise to a search of Amazon's books for the title
 *  and writer; `tag` is the Associates tracking ID. What the studio earns from it is said on Support. These are plain
 *  links: nothing is fetched from either site. */
const shop = JSON.parse(await readFile(join(HERE, 'bookshop.json'), 'utf8'))
for (const k of ['free', 'asin']) for (const id of Object.keys(shop[k])) if (!shelf.books.some((b) => b.id === id)) throw new Error(`nicety/bookshop.json names no Book: ${id}`)
const buyAt = (b) => {
  const tag = shop.amazon.tag ? `tag=${encodeURIComponent(shop.amazon.tag)}` : ''
  if (shop.asin[b.id]) return `https://${shop.amazon.store}/dp/${shop.asin[b.id]}${tag ? `?${tag}` : ''}`
  return `https://${shop.amazon.store}/s?k=${encodeURIComponent(`${b.title} ${b.writer?.name ?? b.writer}`).replace(/%20/g, '+')}&i=stripbooks${tag ? `&${tag}` : ''}`
}
const whole = (b) => `<p class="whole-links">${shop.free[b.id] ? `<a href="${esc(shop.free[b.id])}" rel="noopener">Free online</a> <span aria-hidden="true">·</span> ` : ''}<a href="${esc(buyAt(b))}" rel="sponsored noopener">In print (#ad)</a></p>`

function noteForm(page, about, open = 'Write to us about this page') {
  if (!NOTES) return ''
  return `<section class="write" data-endpoint="${esc(notes.endpoint)}"${page ? ` data-page="${esc(JSON.stringify(page))}"` : ''} hidden>
${open ? `<p class="write-open"><button type="button" aria-expanded="false" aria-controls="note-form">${open}</button></p>` : ''}
<form id="note-form" class="note-form${open ? '' : ' bare'}" novalidate${open ? ' hidden' : ' aria-label="A note to us"'}>
${open ? `<h2 class="label">A note to us</h2>
<p class="write-about">${about ? `${about} ` : ''}We read every note and are grateful for each one.</p>` : ''}
<label class="sr" for="note-text">Your note</label>
<textarea id="note-text" rows="5" maxlength="4000" required placeholder="Anything at all: something you liked, a mistake, an idea"></textarea>
<div class="kinds" role="group" aria-label="What kind of note it is, if you like">${[['note', 'A note'], ['mistake', 'A mistake'], ['idea', 'An idea']].map(([k, t]) => `<button type="button" aria-pressed="false" data-kind="${k}">${t}</button>`).join('')}</div>
<label for="note-email">Your email, if you would like a reply</label>
<input id="note-email" type="email" maxlength="254" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="Optional">
<div class="trap" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
<p class="sent-with">${page ? 'Your note is sent with the name of this page. ' : ''}<span data-reply="Your email is used only to reply to this note.">With no email, we cannot reply.</span></p>
<div role="alert"><p class="note-say" hidden></p></div>
<p><button type="submit" class="pill">Send</button></p>
</form>
<p class="note-done" role="status" tabindex="-1" hidden>${print('thanks', ' small', '7em', true)}Sent. Thank you: we read every note.</p>
</section>`
}

function passagePage(b, p) {
  const lead = p.words.find((w) => w.lead) ?? p.words[0]
  const others = p.words.filter((w) => w !== lead)
  const at = `/nicety/books/${b.id}/`
  const wordNote = (w, first) => `<div class="entry${first ? ' lead' : ''}">
<p class="headword"><dfn>${esc(w.word)}</dfn>${w.pronunciation ? ` <span class="pron">/${esc(w.pronunciation)}/</span>` : ''}</p>
${w.part_of_speech || w.register ? `<p class="pos">${[w.part_of_speech, w.register].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
<p class="gloss">${rich(w.meaning)}</p>
${first && p.explanation ? paragraphs(p.explanation, 'explanation') : ''}
${w.definition ? `<details class="full"><summary>The word in full</summary><p>${rich(w.definition)}</p></details>` : ''}
</div>`
  const fine = p.fine_points.map((f) => {
    const test = f.test_read
    const close = f.words.map((w) => w.met ? `<b>${esc(w.word)}</b>` : `<span>${esc(w.word)}</span>`).join(' <i aria-hidden="true">·</i> ')
    const name = `aria-label="A fine point: ${esc(f.words.map((w) => w.word).join(', '))}"`
    // the passage's own fine point stands open; one that comes with its word waits to be opened, as the app's card does
    const open = f.own !== false
    return `${open ? `<section class="fine" ${name}>
<h2 class="label">A fine point</h2>
<p class="close-words">${close}</p>` : `<details class="fine">
<summary><span class="label">A fine point</span> <span class="close-words">${close}</span></summary>`}
${f.gloss ? `<p class="fgloss">${rich(f.gloss[0].toUpperCase() + f.gloss.slice(1))}.</p>` : ''}
${test ? `<dl class="test">${test.rungs.map((t) => `<div><dt>${rich(t.question)}</dt><dd>${rich(t.answer)}</dd></div>`).join('')}</dl>${test.rest ? `<p class="closing">${rich(test.rest)}</p>` : ''}` : f.test ? `<p>${rich(f.test)}</p>` : ''}
${f.parting ? paragraphs(f.parting) : ''}
${f.overlap ? paragraphs(f.overlap) : ''}
${open ? '</section>' : '</details>'}`
  }).join('\n')
  // beside its paraphrase an original goes without the speaker's name, and only that: "This above all:" is Polonius's
  const said = (p.turns ?? []).map((t) => t.speaker).filter(Boolean)
  const speaks = said.length ? new RegExp(`^(?:${said.map(escRe).join('|')}): `) : /(?!)/
  const pe = p.plain_english && `<details class="plain">
<summary>Plain English</summary>
${p.plain_english_groups?.length ? `<div class="pairs">${p.plain_english_groups.map((g) => `<div class="o" aria-hidden="true">${body(g.original.replace(/^\n+|\s+$/g, '').replace(speaks, ''), true)}</div><div class="p">${paraphrase(g.paraphrase, said)}</div>`).join('\n')}</div>` : `<div class="p">${paraphrase(p.plain_english, said)}</div>`}
</details>`
  const credit = [esc(p.credit.writer), `<cite>${esc(p.credit.work)}</cite>`, p.part && !/^[^a-z]+$/.test(p.part) ? esc(p.part) : null, p.credit.translator ? `tr. ${esc(p.credit.translator)}` : null].filter(Boolean).join(', ')
  const size = hasVerse(p.text) || p.turns?.length ? '' : p.text.length <= 150 ? ' short' : p.text.length <= 330 ? ' middling' : ''
  // the way on names the next passage's word, as the app's does
  const after = p.next && b.passages.find((q) => q.code === p.next)
  const word = after && (after.words.find((w) => w.lead) ?? after.words[0])
  const mine = writers.get(b.writer.id), more = !p.next && mine?.published?.length > 1 ? mine : null
  // at a Book's end: the writer's other Books, or the shelf's
  const others3 = p.next ? [] : more ? more.books.filter((id) => id !== b.id && books.has(id)).slice(0, 3) : ((at) => [1, 2, 3].map((n) => shelf.books[(at + n) % shelf.books.length].id))(shelf.books.findIndex((x) => x.id === b.id))
  const onward = after && `<a class="next-card" rel="next" href="${at}${p.next}/"><img class="nc" src="/nicety/img/covers/${b.id}-360.avif" width="360" height="450" alt="" loading="lazy" decoding="async"><span class="nl">Next passage <span aria-hidden="true">·</span> ${after.number} of ${b.passages.length}</span>${word ? ` <span class="nw">${esc(word.word)}</span> <span class="ng">${rich(word.meaning)}</span>` : ''}<span class="go" aria-hidden="true">›</span></a>`
  return `<article class="leaf">
<h1 class="running"><a class="in" href="${at}">${esc(b.title)}</a> <a class="where" href="${at}#p-${p.code}">Passage ${p.number} of ${b.passages.length}</a></h1>
<div class="size" role="group" aria-label="Text size" hidden><button type="button" data-size="-1" aria-label="Smaller text"><span aria-hidden="true">A</span></button><button type="button" data-size="1" aria-label="Larger text"><span aria-hidden="true">A</span></button></div>
<div class="sheet page">
${p.context ? `<p class="context">${rich(p.context)}</p>` : ''}
<blockquote class="quotation${hasVerse(p.text) ? ' verse' : ''}${size}">
${quotation(p, true)}
</blockquote>
<p class="credit">${credit}</p>
<div class="under">${pe || ''}<a class="listen" href="${storeHref('listen')}">Listen in the app</a></div>
${wordSheet(lead, '<a href="#word-h">The note on this word</a>')}
</div>
<div class="sheet notes">
<span class="flower" aria-hidden="true">❦︎</span>
<section class="word" aria-labelledby="word-h">
<h2 id="word-h" class="sr">The word</h2>
${wordNote(lead, true)}
${others.length ? `<h3 class="label also">Also in this passage</h3>\n${others.map((w) => wordNote(w, false)).join('\n')}` : ''}
</section>
${fine}
</div>
<nav class="onward" aria-label="This Book">
${onward || `<div class="end"><span class="star" aria-hidden="true">✦</span><p class="end-t">That was the last of ${b.passages.length} passages from <cite>${esc(b.title)}</cite></p></div>
<a class="next-card" href="${more ? `/nicety/writers/${more.id}/` : '/nicety/'}"><span class="ncs">${others3.map((id) => `<img src="/nicety/img/covers/${id}-360.avif" width="360" height="450" alt="" loading="lazy" decoding="async">`).join('')}</span><span class="nl">Read on</span> <span class="nw">${more ? `More by ${esc(more.name)}` : 'Choose another Book'}</span><span class="go" aria-hidden="true">›</span></a>`}
<p class="ways">${p.previous ? `<a rel="prev" href="${at}${p.previous}/">Previous passage</a> ` : ''}<a href="${at}#thread-h">All ${b.passages.length} passages</a>${more && !p.next ? '<br><a href="/nicety/">Another Book</a>' : ''}</p>
</nav>
<p class="app-line">${invite(p.next ? 'passage' : 'book-end', 'Get the Nicety app', 'Try a lesson in Nicety')}</p>
<div class="keep-reading"><p>Read the whole of <cite>${esc(b.title)}</cite></p>
${whole(b)}</div>
${noteForm({ kind: 'passage', id: p.id, title: `${b.title}: ${p.title}` }, `About the passage from <cite>${esc(b.title)}</cite>.`)}
</article>`
}

// ---------------------------------------------------------------- a writer

function writerPage(w) {
  const theirs = w.books.map((id) => shelf.books.find((b) => b.id === id)).filter(Boolean).sort((a, b) => a.year - b.year)
  const first = theirs.find((b) => b.published && shelves.lines.get(b.id)?.worded)
  const said = first && { b: first, l: shelves.lines.get(first.id), look: worldStyle(first.id) }
  return `<article class="writer">
<header>
${portrait(w.id, w.name, { alt: `${w.name}, a relief print after a portrait`, sizes: '(min-width: 37em) 15em, 11em', eager: true }, ' large')}
<h1>${esc(w.name)}</h1>
${w.dates ? `<p class="dates">${esc(w.dates)}</p>` : ''}
</header>
<div class="intro">
${paragraphs(w.intro)}
</div>
${said ? `<figure class="band wband"><blockquote><a href="/nicety/books/${said.b.id}/${said.l.code}/">${said.l.html}</a></blockquote><figcaption><cite>${esc(said.b.title)}</cite></figcaption><img class="band-cover" src="/nicety/img/covers/${said.b.id}-360.avif" width="360" height="450" alt="" loading="lazy" decoding="async"></figure>
<style>.wband{--hall:${said.look.light.hall};--on:${said.look.light.on};--onsoft:${said.look.light.onsoft}}@media (prefers-color-scheme:dark){.wband{--hall:${said.look.dark.hall};--on:${said.look.dark.on};--onsoft:${said.look.dark.onsoft}}}</style>` : ''}
<section aria-labelledby="books-h">
<h2 id="books-h" class="label">Books</h2>
<ul class="their">${theirs.map((b) => `<li>${b.published ? `<a class="tc" href="/nicety/books/${b.id}/" tabindex="-1" aria-hidden="true">${picture('covers', b.id, { sizes: '8em' })}</a>` : `<span class="tc">${picture('covers', b.id, { sizes: '8em' })}</span>`}<div>${b.published ? `<a href="/nicety/books/${b.id}/">${esc(b.title)}</a>` : `<span class="t">${esc(b.title)}</span>`} <span class="meta">${esc(b.date ?? b.year)}${b.translator ? ` · translated by ${esc(b.translator)}` : ''} · ${count(b.passages, 'passage')}${b.published ? '' : ' · soon'}</span>${books.has(b.id) ? `<p>${esc(firstSentence(books.get(b.id).about))}</p>` : ''}</div></li>`).join('\n')}</ul>
</section>
<p class="all-writers"><a href="/nicety/writers/">All the writers</a></p>
</article>`
}

// ---------------------------------------------------------------- the app

// The app's page is a small lesson the visitor does, not an account of the app: a question on two close words, the
// card that parts them, a passage with its word, a quiz question and the road it opens, tomorrow's lock screen, and
// every word in the Books to touch. What it says and shows is Nicety's own (`nicety/data/app.json`).

/** A taught word's short note, as the sheet that comes up from the bottom of the screen. */
const wordSheet = (w, more) => `<div id="word-sheet" class="word-sheet" popover role="dialog" aria-label="The word: ${esc(w.word)}">
<p class="headword"><dfn>${esc(w.word)}</dfn>${w.pronunciation ? ` <span class="pron">/${esc(w.pronunciation)}/</span>` : ''}</p>
${w.part_of_speech || w.register ? `<p class="pos">${[w.part_of_speech, w.register].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
<p class="gloss">${rich(w.meaning)}</p>
<p class="sheet-ways">${more}<button type="button" popovertarget="word-sheet" popovertargetaction="hide">Close</button></p>
</div>`

/** A topic of the app's, by name only (app.json `topics`): some of its distinctions and some of its words, and how
 *  many more of each the app holds. Meanings stay in the app. */
/** The colors a topic's words are set in: ten of the Books' own, taken evenly from around the wheel. */
const HUES = (() => { const all = hueOrder(shelf.books.filter((b) => colors[b.id])); return Array.from({ length: 10 }, (_, i) => all[Math.floor(i * all.length / 10)].id) })()
function topicSample(t) {
  // up to ten of *Close, but not the same*, in the topic's order, two from a heading at most; four *Easily mixed up*
  const close = [], from = new Map()
  for (const x of t.distinctions.filter((x) => x.section === 'Close, but not the same')) {
    if (close.length === 10) break
    if (x.group && (from.get(x.group) ?? 0) === 2) continue
    from.set(x.group, (from.get(x.group) ?? 0) + 1); close.push(x)
  }
  const mixed = t.distinctions.filter((x) => x.section === 'Easily mixed up').slice(0, 4)
  // twenty words, spread from A to Z
  const n = Math.min(20, t.words.length), words = Array.from({ length: n }, (_, i) => t.words[Math.round(i * (t.words.length - 1) / Math.max(1, n - 1))])
  let k = 0
  const hue = () => `c${(k++ * 7) % HUES.length}`
  const pairs = (list) => `<ul class="pairs-list">${list.map((x) => `<li class="${hue()}">${x.words.map(esc).join(' <i aria-hidden="true">/</i> ')}</li>`).join('')}</ul>`
  const more = [[t.distinctions.length - close.length - mixed.length, 'distinction'], [t.words.length - words.length, 'word']].filter(([k]) => k > 0).map(([k, what]) => `${k} more ${what}${k === 1 ? '' : 's'}`)
  return `<h3>${esc(t.name)}</h3>
<p class="count">${count(t.words.length, 'word')} · ${count(t.distinctions.length, 'distinction')}</p>
<p class="label">Close, but not the same</p>
${pairs(close)}
${mixed.length ? `<p class="label">Easily mixed up</p>\n${pairs(mixed)}` : ''}
<p class="label">Words</p>
<p class="wordrun">${words.map((w) => `<span class="${hue()}">${esc(w)}</span>`).join(' ')}</p>
${more.length ? `<p class="rest">The app explains ${more.join(' and ')} on this topic.</p>` : ''}`
}

function appPage() {
  const c = app.distinction, o = app.opening, q = app.distinction_question, note = app.lock_screen
  const cap = (w) => w[0].toUpperCase() + w.slice(1)
  const [said, ...reply] = o.passage.text.split(/\n{2,}/)
  const answer = (why) => `<p class="verdict">${esc(cap(o.answer))}.</p>${paragraphs(why)}${reply.length ? `\n<blockquote class="reply">${reply.map((t) => `<p>${hang(rich(t))}</p>`).join('')}</blockquote>` : ''}`
  const other = c.words.find((w) => w !== o.answer)
  const shown = c.in_the_books.find((g) => g.word === other).passages[0]
  const leafBook = books.get(shown.book), leaf = leafBook.passages.find((p) => p.code === shown.code)
  const lead = leaf.words.find((w) => w.lead) ?? leaf.words[0]
  const list = [...q.choices].sort()
  const or = `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`
  const [bookLine, ...quoted] = note.body.split('\n')
  const T = app.totals, num = (k) => k.toLocaleString('en')
  if (app.road.reduce((k, v) => k + v.lessons, 0) !== T.lessons) throw new Error('The road: its volumes do not add up to the lessons')
  // a lesson's readings by name, as its contents list them: a distinction's words, or a passage's word and its Book
  const reading = (it, i) => it.kind === 'distinction' ? `<li><b class="c${(i * 7) % HUES.length}">${it.words.map(esc).join(' <i aria-hidden="true">/</i> ')}</b></li>`
    : `<li><b class="c${(i * 7) % HUES.length}">${esc(it.words[0])}</b>${it.work ? ` <span><cite>${esc(it.work)}</cite></span>` : ''}</li>`
  const lessonCard = (l, i) => `<div class="tab-panel lesson-card" data-tab="${i}">
<p class="label">Lesson ${l.number} · ${esc(l.volume)}</p>
<h3>${esc(l.title)}</h3>
<p class="intro">${rich(l.intro)}</p>
<ol class="readings">${l.items.map(reading).join('')}</ol>
<p class="then">${count(l.items.length, 'reading')} and a quiz</p>
</div>`
  // two of each, which is what a phone's width holds in a row
  const someLessons = app.lessons.slice(0, 2), someTopics = app.topics.slice(0, 2)
  let stop = 0
  const volume = (v) => `<li><span class="vn">${esc(v.name)}</span><span class="dots" aria-hidden="true">${Array.from({ length: v.lessons }, () => `<i${++stop <= someLessons.length ? ' class="on"' : ''}></i>`).join('')}</span><span class="sr">, ${count(v.lessons, 'lesson')}</span></li>`
  const tabs = (label, names) => `<div class="tabs" role="group" aria-label="${label}" hidden>${names.map((n, i) => `<button type="button" aria-pressed="${i === 0}">${esc(n)}</button>`).join('')}</div>`
  // the notebook's rows: what the visitor has just read, as the app would file them
  const savedLine = plain(leaf.opening ?? leaf.text)
  const few = shelf.books.filter((b) => b.published).slice(0, 5)
  return `<article class="lesson">
<h1 class="eyebrow">Nicety for iPhone and Android${LIVE ? '' : ' <span>· Coming soon</span>'}</h1>
<p class="thesis">The app has the ${T.books === 100 ? 'hundred' : num(T.books)} Books you can read here, every passage read aloud, and far more: ${T.lessons === 100 ? 'a hundred' : num(T.lessons)} lessons, a notebook, and over ${num(Math.floor((T.words + T.distinctions) / 1000) * 1000)} words and distinctions. Try a little of it.</p>
<ol class="steps" aria-hidden="true" hidden>${'<li></li>'.repeat(9)}</ol><script>if('IntersectionObserver' in window)document.currentScript.previousElementSibling.hidden=false</script>

<section class="act a-ask" id="ask" aria-labelledby="ask-h">
<div class="slip" data-answer="${esc(o.answer)}">
<p class="from"><cite>${esc(o.passage.work)}</cite> · ${esc(o.passage.writer)}</p>
<p class="ctx">${rich(o.passage.context)}</p>
<blockquote><p>${hang(rich(said))}</p></blockquote>
<h2 id="ask-h">${esc(o.question)}</h2>
<div class="two" role="group" aria-label="${esc(o.question)}" hidden>${o.choices.map((w) => `<button type="button">${esc(w)}</button>`).join('')}</div>
<div role="status"><div class="told" hidden><div class="right">${answer(o.why)}</div><div class="wrong">${answer(o.why_after_irony)}</div></div></div>
<details class="unscripted"><summary>The answer</summary>${answer(o.why)}</details>
<script>(function(a){a.hidden=true;a.previousElementSibling.previousElementSibling.hidden=false})(document.currentScript.previousElementSibling)</script>
</div>
</section>

<section class="act a-card" id="card" aria-labelledby="card-h">
<h2 id="card-h" class="cue">How they part</h2>
<div class="card" aria-label="${esc(c.title)}">
<div class="plate-q">
<p class="label">A fine point</p>
<p class="kind">${esc(c.kind)}</p>
<dl class="test">${c.plate.rungs.map((t) => `<div><dt>${rich(t.question)}</dt><dd>${esc(t.word)}</dd></div>`).join('')}</dl>
${c.plate.rest ? `<p class="closing">${rich(c.plate.rest)}</p>` : ''}
</div>
<details><summary>The whole card</summary>
${paragraphs(c.parting)}
${c.in_use ? `<h3 class="label">In use</h3>\n${paragraphs(c.in_use)}` : ''}
</details>
</div>
</section>

<section class="act a-leaf" id="leaf" aria-labelledby="leaf-h">
<h2 id="leaf-h" class="cue">And this is ${esc(other)}</h2>
<p class="say">Every passage also teaches a word. Tap it.</p>
<div class="page">
${leaf.context ? `<p class="context">${rich(leaf.context)}</p>` : ''}
<blockquote class="quotation short">
${quotation(leaf, true)}
</blockquote>
<p class="credit">${esc(leaf.credit.writer)}, <cite>${esc(leaf.credit.work)}</cite></p>
${shown.explanation ? `<details><summary>Why it is ${esc(other)}</summary>${paragraphs(shown.explanation)}</details>` : ''}
</div>
${wordSheet(lead, '')}
</section>

<section class="act a-lessons" id="lessons" aria-labelledby="lessons-h">
<h2 id="lessons-h" class="cue">${num(T.lessons)} lessons</h2>
<p class="say">Each lesson has twelve readings, then a quiz. Here are the first two.</p>
${tabs('Lessons', someLessons.map((l) => l.title))}
${someLessons.map(lessonCard).join('\n')}
<ol class="volumes" aria-label="The road: ${num(T.lessons)} lessons in ${app.road.length} volumes">
${app.road.map(volume).join('\n')}
</ol>
</section>

<section class="act a-notebook" id="notebook" aria-labelledby="notebook-h">
<h2 id="notebook-h" class="cue">Your notebook</h2>
<p class="say">Save a word, a distinction or a passage. Then quiz yourself on what you saved.</p>
<div class="notebook">
<p class="filed" role="status"><span class="on">Learning <b data-learning>2</b></span><span>Known <b data-known>0</b></span><span>All 2</span></p>
<ul class="saved">
<li data-saved="quizzed"><p class="sw">${c.words.map(esc).join(' <i aria-hidden="true">/</i> ')} <span class="tag">Distinction</span></p><p class="sg">${esc(cap(c.gloss))}</p></li>
<li><p class="sw">${esc(lead.word)} <span class="tag">Passage</span></p><p class="sq">${esc(savedLine)}</p><p class="sg"><cite>${esc(leaf.credit.work)}</cite> · ${esc(leaf.credit.writer)}</p></li>
</ul>
<p class="quiz-all" hidden><button type="button" class="pill">Quiz all</button></p>
<div class="quiz" data-answer="${esc(q.answer)}">
<p class="stem">${esc(q.gap.before)}<span class="blank"><span class="sr">blank</span></span>${esc(q.gap.after)}</p>
<div class="choices" role="group" aria-label="Which word fits?" hidden>${list.map((x) => `<button type="button">${esc(x)}</button>`).join('')}</div>
<div role="status"><p class="why" hidden>${rich(q.why)}</p></div>
<p class="after right" hidden><button type="button" class="pill quiet" data-know>I know this now</button></p>
<p class="after miss" hidden>Questions you miss come back until you get them right.</p>
<div class="unscripted"><p>${esc(cap(or))}?</p><details><summary>The answer</summary><p>${rich(q.why)}</p></details></div>
</div>
</div>
</section>

<section class="act a-books" id="books" aria-labelledby="books-h">
<h2 id="books-h" class="cue">${num(T.books)} Books</h2>
<p class="say">Read ${num(T.passages)} of their best passages.</p>
<ul class="few">
${few.map((b) => `<li><div class="bk"><span class="stand">${picture('covers', b.id, { alt: `${b.title}, by ${b.writer}`, sizes: '(min-width: 40em) 7em, 18vw' })}</span></div></li>`).join('\n')}
</ul>
</section>

<section class="act a-share" id="share" aria-labelledby="share-h">
<h2 id="share-h" class="cue">Share a passage</h2>
<p class="say">Turn any passage in a Book into a picture to send. Choose the paper, lettering and frame, and add a few words of your own.</p>
<div class="shared">${((pics) => `<p class="shown"><picture><source type="image/avif" srcset="/nicety/img/share/${pics[0][0]}-360.avif 360w, /nicety/img/share/${pics[0][0]}-720.avif 720w" sizes="(min-width: 60em) 23em, 76vw"><img src="/nicety/img/share/${pics[0][0]}.jpg" width="720" height="900" alt="A picture made in the app: ${pics[0][1]}" loading="lazy" decoding="async"></picture></p>
<div class="picks" role="group" aria-label="More pictures" hidden>${pics.map(([n, alt], i) => `<button type="button" aria-pressed="${i === 0}" data-pic="${n}" data-alt="A picture made in the app: ${alt}"><img src="/nicety/img/share/${n}-360.avif" width="360" height="450" alt="${alt[0].toUpperCase()}${alt.slice(1)}" loading="lazy" decoding="async"></button>`).join('')}</div>`)([['dickinson', 'four lines by Emily Dickinson in a handwritten face on sage paper, under the note “Happy birthday, dear friend”'], ['jane-eyre', 'a line from Jane Eyre in italic, on sky paper with a ruled frame'], ['twelfth-night', 'three lines from Twelfth Night in copperplate, on dark paper'], ['stray-birds', 'a line from Stray Birds in a fine script, on rose paper with a frame of flowers']])}</div>
</section>
<section class="act a-tomorrow" id="tomorrow" aria-labelledby="tomorrow-h">
<h2 id="tomorrow-h" class="cue">Tomorrow</h2>
<div class="phone">
<p class="day" aria-hidden="true" data-tomorrow>Tomorrow</p>
<p class="clock" aria-hidden="true">9:41</p>
<p class="note"><img src="/nicety/img/icon-book.png" width="40" height="40" alt="Nicety:"><span><b>${esc(note.title)}</b><span class="b">${esc(bookLine)}<br>${esc(quoted.join(' '))}</span></span></p>
</div>
<p class="say">Up to four passages a day, if you choose.</p>
</section>

<section class="act a-topics" id="words" aria-labelledby="words-h">
<h2 id="words-h" class="cue">Over ${num(Math.floor((T.words + T.distinctions) / 1000) * 1000)} words and distinctions</h2>
<p class="say">Browse them in ${num(T.topics)} topics. Here are two.</p>
${tabs('Topics', someTopics.map((t) => t.name))}
${someTopics.map((t, i) => `<div class="tab-panel topic" data-tab="${i}">\n${topicSample(t)}\n</div>`).join('\n')}
</section>

<section class="act a-end" aria-label="Nicety for iPhone and Android">
<img src="/nicety/img/icon-book.png" width="120" height="120" alt="The Nicety app icon: a small red leather book">
<p class="name">Nicety</p>
<p class="store">${stores('app', ' class="pill"') ?? SOON}</p>
<p class="free">Nicety is free.</p>
<p class="small">The quotations are in the public domain. The notes, covers and portraits are © 2026 Butterfly Farm Studio Limited.</p>
</section>
</article>`
}
/** The page's own colors: the card's stock, the slip in its Book's color, and the leaf's paper.
 *  The page itself is the room at dusk, whatever the hour. */
function appCss() {
  const slip = worldStyle(app.opening.passage.book).light
  const shown = app.distinction.in_the_books.find((g) => g.word !== app.opening.answer).passages[0]
  const hues = HUES.map((id, i) => {
    const a = bookLook(true, colors[id]).accent
    for (const ground of [DUSK, '#231B15']) if (contrast(a, ground) < 4.5) throw new Error(`Contrast: ${id}'s color reads ${contrast(a, ground).toFixed(2)} on the app page`)
    return `.c${i}{color:${a}}`
  }).join('')
  return `<style>.card{${vars(cardLook(false))}}.slip{--hall:${slip.hall};--on:${slip.on};--onsoft:${slip.onsoft}}.a-leaf .page{${vars(bookLook(false, colors[shown.book]))}}${hues}</style>`
}
const DUSK = '#17110D'

// ---------------------------------------------------------------- writing it out

const pages = [] // { path, html, listed }
const add = (path, html, listed = true) => pages.push({ path, html, listed })
const describe = 'Read the best passages from a hundred classic Books. Each passage teaches a word. Fine points explore the differences between similar words. Free to read, from Nicety.'

add('/nicety/', page({
  path: '/nicety/', kind: 'shelf', title: 'Nicety: classic Books and a finer vocabulary, one passage at a time', description: describe, main: shelfPage(), early: todayFirst(),
  head: '<link rel="alternate" type="application/atom+xml" title="Nicety: today’s passage" href="/nicety/feed.xml">\n' + shelfCss() + ld({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Nicety', url: `${SITE}/nicety/`, publisher: { '@type': 'Organization', name: 'Butterfly Farm Studio Limited', url: `${SITE}/` } }),
}))
add('/nicety/gone/', page({
  path: '/nicety/gone/', canonical: '/nicety/', noindex: true, kind: 'shelf', title: 'Page not found | Nicety', description: describe,
  main: shelfPage('We couldn’t find that page. Every Book is in <a href="#shelves">the Library</a> below.'), head: shelfCss(), early: todayFirst(),
}), false)
add('/nicety/app/', page({
  path: '/nicety/app/', kind: 'app', title: 'Nicety: Words & Nuance, for iPhone and Android',
  description: `Is Mr. Bennet being ironic or sarcastic? Try a question from Nicety, a free vocabulary app${LIVE ? '' : ' coming soon'} for iPhone and Android.`,
  main: appPage(),
  stage: DUSK, head: appCss() + ld({
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Nicety: Words & Nuance', operatingSystem: 'iOS, Android',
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
        const sentences = block.replace(/\s*\n\s*/g, ' ').match(new RegExp(`.+?(?:${NOT_SHORT}[.!?…]["”’)]*(?=\\s|$)|$)`, 'gs')) ?? [block]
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
  // a sentence cut short inside its italics closes them
  if ((s.match(/\*/g)?.length ?? 0) % 2) s += '*'
  if ((s.match(/_/g)?.length ?? 0) % 2) s += '_'
  if ((s.match(/“/g)?.length ?? 0) > (s.match(/”/g)?.length ?? 0)) s += '”'
  return { html: rich(s, { forms: p.marked, stage: !!p.turns?.length }).replace(/\n+/g, '<br>'), verse }
}

const askedOf = new Set(), toldOf = new Set()
const sameTitle = new Set(shelf.books.map((b) => b.title).filter((t, i, all) => all.indexOf(t) !== i))
for (const b of books.values()) {
  const world = worldStyle(b.id)
  const cloth = { hall: world.light.hall, on: world.light.on, onsoft: world.light.onsoft }
  const bookPoster = poster(`${b.id}.jpg`, { kind: 'book', ...cloth, cover: b.id, title: esc(b.title), writer: esc(b.writer.name), counts: `${count(b.passages.length, 'passage')} · ${count(new Set(b.passages.flatMap((p) => p.words.map((w) => w.word))).size, 'word')}` }) ?? bookImage(b.id)
  const at = `/nicety/books/${b.id}/`
  const wordOf = (p) => (p.words.find((w) => w.lead) ?? p.words[0]).word
  const about = `Read ${b.passages.length} passages from ${b.title} by ${b.writer.name}${b.translator ? `, translated by ${b.translator}` : ''}. Each teaches a word, from “${wordOf(b.passages[0])}” to “${wordOf(b.passages.at(-1))}”.`
  const bookLd = ld({
    '@context': 'https://schema.org', '@type': 'Book', name: b.title, author: { '@type': 'Person', name: b.writer.name },
    ...(b.year && !/BC.*AD/.test(b.date ?? '') ? { datePublished: String(b.year) } : {}), url: SITE + at, image: SITE + bookImage(b.id),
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
    // A title a search result shows whole: the line that holds the word, where a whole line fits; otherwise the question
    // the page answers, and the line goes in the description. Where two Books share a title, the writer is named.
    const named = `${b.title}${sameTitle.has(b.title) ? ` by ${b.writer.name}` : ''}`
    const inMarks = (t) => /^…?[“‘]/.test(t) ? t : `“${t.replace(/“/g, '‘').replace(/”/g, '’')}”`
    const short = excerpt(p, Math.max(34, Math.min(60, 72 - named.length - ' | Nicety'.length)))
    const lead = p.words.find((w) => w.lead) ?? p.words[0]
    const form = holds(p).exec(plain(p.text))?.[0].toLowerCase() ?? lead.word
    const asked = `What “${form}” means in ${named} | Nicety`
    const whole1 = !short.includes('…') || KEEP.has(p.code) || askedOf.has(asked) // a word taught twice in a Book: the second by its line
    if (!whole1) askedOf.add(asked)
    const meaning = plain(lead.meaning), gloss = `${lead.word}: ${meaning.length > 80 ? clip(meaning, 80) : `${meaning.replace(/[.]$/, '')}.`}`
    const plainly = `${gloss} Read the passage from ${b.title} by ${b.writer.name}, with a note on the word${p.plain_english ? ' and a plain English version' : ''}.`
    // a word taught twice in a Book would give two pages the same description: the second leads with its line
    const told = whole1 && !toldOf.has(plainly) ? plainly : `${inMarks(excerpt(p, 100))} ${b.writer.name}, ${b.title}. ${gloss}`
    toldOf.add(told)
    const links = `${p.previous ? `\n<link rel="prev" href="${at}${p.previous}/">` : ''}${p.next ? `\n<link rel="next" href="${at}${p.next}/">` : ''}`
      + (p.next ? `\n<script type="speculationrules">{"prefetch":[{"urls":["${at}${p.next}/"]}]}</script>` : '')
    add(path, page({
      path, kind: 'leaf', world, image: poster(`${b.id}/${p.code}.png`, { kind: 'passage', ...cloth, ...posterLines(p), writer: esc(p.credit.writer), work: esc(p.credit.work) }) ?? bookPoster,
      title: whole1 ? `${inMarks(short)} ${named} | Nicety` : asked,
      description: told,
      imageAlt: `${/^[“‘]/.test(line) ? line : `“${line}”`} ${p.credit.writer}, ${p.credit.work}`,
      main: passagePage(b, p), head: links + crumbs(['Nicety', '/nicety/'], [b.title, at], [`Passage ${p.number}`, path]),
    }))
  }
}
for (const w of writers.values()) {
  const path = `/nicety/writers/${w.id}/`
  add(path, page({
    path, kind: 'writer-page', title: `${w.name}${w.dates ? ` (${w.dates})` : ''} | Nicety`, description: ((t) => `A short life of ${w.name}, and passages to read from ${t.length > 4 ? `${t.slice(0, 3).join(', ')} and ${t.length - 3} more Books` : t.length > 1 ? `${t.slice(0, -1).join(', ')} and ${t.at(-1)}` : t[0]}.`)(w.books.map((id) => shelf.books.find((b) => b.id === id)).filter((b) => b?.published).map((b) => b.title)),
    ...(w.portrait ? { image: `/nicety/img/writers/${w.id}.jpg` } : {}), main: writerPage(w), head: crumbs(['Nicety', '/nicety/'], [w.name, path]),
  }))
}
// The writers: the Library with its writers on the line, and the page opened there.
add('/nicety/writers/', page({
  path: '/nicety/writers/', kind: 'library', title: 'Writers | Nicety', head: shelfCss(),
  description: `The ${LIB.named.length} writers of Nicety’s hundred Books, from ${LIB.eldest} to ${LIB.youngest}, each with a short life.`,
  main: `${library({ view: 'time', line: 'writers', top: 'h1' })}\n${appBand}`,
}))

// ---- deleting an account (/nicety/delete-account/)
// The one page that signs a reader in, and only so that they can delete their account: Google Play requires a way to
// do it without the app. nicety/account.config.json holds the Firebase web config (public values), the function's
// name and region, and `deployed`: whether the function is live. Until it is, the page is left out of the build,
// unless asked for:
//   NICETY_ACCOUNT=1 node nicety/build.mjs     the page with its real way to Firebase, to look at locally
//   NICETY_REHEARSE=1 node nicety/build.mjs    the page with a stand-in that signs nobody in and deletes nothing
const APPLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>'
const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>'
const account = JSON.parse(await readFile(join(HERE, 'account.config.json'), 'utf8'))
function accountPage(backend) {
  return `<article class="account" data-backend="${backend}" data-config="${esc(JSON.stringify({ firebase: account.firebase, deleteAccount: account.deleteAccount }))}">
${print('delete-account', ' beside', '7em')}
<h1>Delete your Nicety account</h1>
<div class="account-about">
<p>Deleting your account removes the notebook kept in it at once: what you saved, the words you marked as known, your quiz results, your places in the Books and the lessons, and your choice of American or British English.</p>
<p>We keep only the account’s random ID and the date it was deleted, so that it stays deleted.</p>
<p>Google, which runs the sign-in, clears its own record of the account from its systems and backups within 180 days.</p>
<p>A notebook that is on a phone stays on that phone until you remove it there or delete the app.</p>
<p>Reading here and in the app needs no account.</p>
</div>
<div class="account-steps">
<section data-step="start">
<p>To delete your account, sign in with the Apple or Google account you use in the app.</p>
<p><button type="button" class="pill" data-go>Continue</button></p>
<noscript><p>Signing in here needs JavaScript.</p></noscript>
</section>
<section data-step="choose" hidden>
<h2 tabindex="-1">Sign in to the account you want to delete</h2>
<p>Apple and Google keep separate notebooks in Nicety, so choose the one you use in the app.</p>
<p class="signin"><button type="button" data-with="apple">${APPLE}Sign in with Apple</button><button type="button" data-with="google">${GOOGLE}Sign in with Google</button></p>
<p class="aside">No notebook is deleted until you confirm it. A sign-in with no notebook is removed.</p>
</section>
<section data-step="confirm" hidden>
<h2 tabindex="-1">Delete this account?</h2>
<p data-who></p>
<p>Its notebook goes with it. This can’t be undone.</p>
<p class="choice"><button type="button" class="pill danger" data-delete>Delete my account</button><button type="button" class="cancel" data-cancel>Cancel</button></p>
</section>
<section data-step="deleting" hidden>
<h2 tabindex="-1">Your account is being deleted…</h2>
</section>
<section data-step="pending" hidden>
<h2 tabindex="-1">Your account is being deleted.</h2>
<p>This is taking longer than usual. It will be gone within a day.</p>
<p><a href="/nicety/">Back to the Books</a></p>
</section>
<section data-step="done" hidden>
<h2 tabindex="-1">Your account has been deleted.</h2>
<p><a href="/nicety/">Back to the Books</a></p>
</section>
<div role="status"><p class="account-note" hidden></p></div>
</div>
</article>`
}
// The pages of plain text. Their words are kept in nicety/pages/, and are not this file's to change.
for (const [name, title, description] of [
  ['privacy', 'Nicety Privacy Policy', 'Nicety keeps what you do in the app on your phone. An account is optional, and you can delete it at any time.'],
  ['support', 'Nicety Support', 'Help with Nicety, the vocabulary app for iPhone and Android. Write to us from this page with a question, a correction or a suggestion.'],
]) {
  let words = (await readFile(join(HERE, 'pages', `${name}.html`), 'utf8')).replace(/<!--[\s\S]*?-->\n?/, '')
  // Support, once notes are live: the note form, already open, stands where the address was. (The wording around it
  // is the user's to approve before `deployed` is set.)
  if (name === 'support' && NOTES) {
    const panel = /<div class="panel">[\s\S]*?<\/div>\n/
    if (!panel.test(words)) throw new Error('Support: the panel with the address is not where the note form expects it')
    words = words.replace(panel, (m) => `${noteForm(null, '', null)}\n<noscript>\n${m}</noscript>\n`)
  }
  // Support: a letter stands over the place to write
  if (name === 'support') words = words.replace('<h2 id="write">', `${print('letter', ' small', '7em', true)}\n<h2 id="write">`)
  const head = existsSync(join(OUT, 'img/prints', `${name}.jpg`)) ? `${print(name, ' beside', '7em')}\n` : ''
  add(`/nicety/${name}/`, page({ path: `/nicety/${name}/`, kind: 'text', title, description, main: `<article class="text">\n${head}${words}</article>` }))
}

// **A friend's invitation to read together** (22 Dec 2026; user, of Astra's suggestions for the key's invitation, "Build",
// by way of Nicety's session): a link shared from the app's Settings, https://nicety.ink/with/#<key>/<number a day>.
// With the app the link opens it; a chat app's own browser never hands it over, so here the page reads the # in the
// browser (as the app does, lib/shared-key.ts readSharedKeyLink) and shows the key, how often, and on a phone
// nicety://with/ with the # unchanged, which the app asks about before taking. The key is never sent anywhere: what
// comes after the # stays in the browser, and the preview a chat shows (READ_WITH_ME, nicety/invitation.mjs) is the
// same for every key. Without the script, or without a key, the page says what the invitation is.
{
  const sample = books.get('austen-pride-and-prejudice')?.passages.find((x) => x.code === '6122fb81')
  const word = sample && (sample.words.find((w) => w.lead) ?? sample.words[0])
  const get = LIVE
    ? `<a class="pill" href="${storeHref('with')}"${STORE.url && STORE.play ? ` data-apple="${appleHref('with')}" data-play="${STORE.play}"` : ''}>Get Nicety free</a>`
    : `<a class="pill" href="/nicety/app/">Try a lesson</a> <span>${SOON}</span>`
  add('/nicety/with/', page({
    path: '/nicety/with/', kind: 'text', noindex: true, banner: true, title: 'Read with me? · Nicety', image: READ_WITH_ME,
    imageAlt: 'Read with me? Over a hare and a badger sitting back to back, each reading a red book.',
    description: 'A friend has invited you to read the same short passages from classic books, at the same time. Free on iPhone and Android.',
    main: `<article class="text with">
<h1>Read with me?</h1>
<p class="lede" id="with-ask">A friend has invited you to read the same short passages from classic books, at the same time.</p>
<div class="with-key" hidden>
<p class="with-label">Shared key</p>
<p class="with-word" id="with-key"></p>
<p><button type="button" class="with-copy" aria-live="polite" hidden>Copy key</button></p>
<p>You’ll both receive the same passages at the same time.</p>
</div>
<p class="app-ways">${get}</p>
<p class="with-after" hidden>Getting Nicety first? Come back to this invitation once it’s installed, as the store won’t bring the key with it.</p>
${sample ? `<figure class="with-sample" aria-label="A passage as it arrives">
<p class="from"><img src="/nicety/img/icon-book.png" width="40" height="40" alt=""><span>Nicety</span><span>now</span></p>
<blockquote>${rich(sample.text, { forms: sample.marked })}</blockquote>
<p class="meaning"><b>${esc(word.word)}</b> ${esc(word.meaning)}</p>
<figcaption>${esc(sample.credit.writer)}, <cite>${esc(sample.credit.work)}</cite></figcaption>
</figure>
` : ''}<p>Read whenever you like. There’s no need to keep up.</p>
<p>Your friend can’t see whether you’ve read a passage.</p>
<script>(function(){var d=document,q=function(s){return d.querySelector(s)},h=location.hash.slice(1),at=h.lastIndexOf('/'),n=at<0?'':h.slice(at+1),key;try{key=decodeURIComponent((at<0?h:h.slice(0,at)).replace(/-/g,' ')).replace(/\\s+/g,' ').trim()}catch(e){return}if(!key||key.length>60)return;var c=/^[1-4]$/.test(n)?+n:0;q('#with-ask').textContent=c?'Your friend has invited you to share '+['one passage','two passages','three passages','four passages'][c-1]+' a day.':'Your friend has invited you to read the same passages.';q('#with-key').textContent=key;q('.with-key').hidden=false;q('.with-after').hidden=false;var copy=q('.with-copy');if(navigator.clipboard){copy.hidden=false;copy.onclick=function(){navigator.clipboard.writeText(key).then(function(){copy.textContent='Copied';setTimeout(function(){copy.textContent='Copy key'},2000)},function(){})}}var ua=navigator.userAgent,w=q('.with .app-ways'),g=w.querySelector('[data-play]');if(!/iPhone|iPod|Android/.test(ua))return;if(g)g.href=/Android/.test(ua)?g.dataset.play:g.dataset.apple;var a=d.createElement('a');a.className='pill';a.href='nicety://with/'+location.hash;a.textContent='Open in Nicety';[].forEach.call(w.querySelectorAll('.pill'),function(p){p.classList.remove('pill')});w.insertBefore(a,w.firstChild)})()</script>
</article>`,
  }), false)
}

// Every Book, for a reader who came for one: the Library alone.
add('/nicety/books/', page({
  path: '/nicety/books/', kind: 'library', title: 'The Library | Nicety', head: shelfCss(),
  description: `All ${shelf.books.length} Books on Nicety: shelf by shelf, down the years, and from A to Z.`,
  main: `${library({ top: 'h1' })}\n${appBand}`,
}))

const accountFiles = []
if (process.env.NICETY_REHEARSE === '1' || account.deployed || process.env.NICETY_ACCOUNT === '1') {
  const rehearse = process.env.NICETY_REHEARSE === '1'
  const name = rehearse ? 'delete-account-rehearsal.js' : 'delete-account-firebase.js'
  const code = rehearse ? await readFile(join(HERE, 'account/rehearsal.js'), 'utf8')
    : (await (await import('esbuild')).build({ entryPoints: [join(HERE, 'account/firebase.js')], bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'eof', write: false, logLevel: 'error' })).outputFiles[0].text
  accountFiles.push([name, code])
  add('/nicety/delete-account/', page({
    path: '/nicety/delete-account/', kind: 'account', title: 'Delete your Nicety account', noindex: true,
    description: 'Delete a Nicety account and the notebook kept in it.',
    head: `<script src="/nicety/delete-account.js?v=${await assetHash('delete-account.js')}" defer></script>`,
    main: accountPage(`/nicety/${name}?v=${createHash('sha1').update(code).digest('hex').slice(0, 8)}`),
  }), false)
}

if (BRITISH) {
  await writeFile(process.env.NICETY_BRITISH, JSON.stringify(pages.map((p) => [p.path, p.html])))
  process.exit()
}
{
  const file = join(tmpdir(), `nicety-british-${process.pid}.json`)
  execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NICETY_BRITISH: file, NICETY_NOW: String(NOW) }, stdio: ['ignore', 'ignore', 'inherit'] })
  const british = new Map(JSON.parse(await readFile(file, 'utf8')))
  await rm(file)
  if (british.size !== pages.length) throw new Error('The two Englishes have not the same pages')
  for (const p of pages) p.html = both(p.html, british.get(p.path), p.path)
}

// take away what the last run wrote, then write
const manifest = join(DEST, '.generated.json')
if (INK) {
  // the whole site, made afresh: the pictures, fonts, stylesheet and scripts, then its own rules for Cloudflare
  await rm(DEST, { recursive: true, force: true })
  const made = /(^|\/)(index\.html|sitemap\.xml|\.generated\.json|\.DS_Store|delete-account-(firebase|rehearsal)\.js)$/
  await cp(OUT, DEST, { recursive: true, filter: (f) => !made.test(f) })
  for (const f of ['books.css', 'books.js', 'delete-account.js']) await writeFile(join(DEST, f), addressed(await readFile(join(OUT, f), 'utf8')))
  for (const f of ['_headers', '_redirects', 'robots.txt']) await cp(join(HERE, 'ink', f), join(DEST, f))
  // the file that lets the app open its links (served before the Worker, which answers any other /.well-known/ with not-found)
  await cp(join(HERE, 'ink', 'well-known'), join(DEST, '.well-known'), { recursive: true })
} else if (existsSync(manifest)) for (const f of JSON.parse(await readFile(manifest, 'utf8'))) await rm(join(DEST, f), { force: true })
const written = []
const put = async (rel, text) => {
  const out = addressed(text)
  if (INK && /\/nicety\/|butterfly\.farm\/nicety/.test(out)) throw new Error(`${rel} still names the old address`)
  await mkdir(dirname(join(DEST, rel)), { recursive: true }); await writeFile(join(DEST, rel), out); written.push(rel)
}
for (const p of pages) await put(p.path.slice('/nicety/'.length) + 'index.html', p.html)
for (const [rel, text] of accountFiles) await put(rel, text)
for (let i = 0; i < dayRows.length; i += DAYS_A_FILE) await put(`today/${i / DAYS_A_FILE}.json`, JSON.stringify(dayRows.slice(i, i + DAYS_A_FILE)))
// what nicety/ink/worker.js needs to write the feed of the days' passages
await put('today/about.json', JSON.stringify({ first: calendar.first, hour: calendar.turns_at_utc_hour, length: dayRows.length, perFile: DAYS_A_FILE, at: '/nicety/books/', books: shelf.books.map((b) => [b.id, b.title, b.writer]) }))
await put('img/strip.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${shelf.books.length * 10} 60" preserveAspectRatio="none">${hueOrder(shelf.books).map((b, i) => { const h = 34 + [...b.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7) % 24; return `<rect x="${i * 10 + 0.6}" y="${60 - h}" width="8.8" height="${h}" rx="1" fill="${b.color}"/>` }).join('')}</svg>`)
await put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
  ...pages.filter((p) => p.listed).map((p) => p.path),
].map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`)
if (!INK) {
  await writeFile(manifest, JSON.stringify(written))
  await writeFile(join(HERE, '.posters.json'), JSON.stringify(posters))
}
console.log(`Nicety: ${pages.length} pages (${books.size} Books, ${[...books.values()].reduce((n, b) => n + b.passages.length, 0)} passages, ${writers.size} writers).`)
