// Makes the pictures that shared links show: one poster for every passage (its opening words on its Book's colour)
// and one for every Book (its cover beside its title). Run by hand after the content changes; what it writes into
// public/nicety/img/posters is committed, and nicety/build.mjs uses each poster that is there.
//
//   node nicety/posters.mjs            makes what is new or changed, takes away what has gone
//   node nicety/posters.mjs --all      makes every one again
//
// It draws them in Chrome (CHROME=/path/to/chrome where it is not in /Applications) and writes them small with sharp.
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'

const HERE = dirname(fileURLToPath(import.meta.url))
const PUBLIC = resolve(HERE, '../public/nicety')
const OUT = join(PUBLIC, 'img/posters')
const LOCK = join(HERE, 'posters.lock.json')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const TABS = 4

const font = async (name) => `url(data:font/woff2;base64,${(await readFile(join(PUBLIC, 'fonts', `${name}.woff2`))).toString('base64')})`
const TEMPLATE = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Big; src: ${await font('Newsreader-N72-380')}; }
@font-face { font-family: Italic; font-style: italic; src: ${await font('Newsreader-N24-400i')}; }
@font-face { font-family: Sans; font-weight: 600; src: ${await font('NicetySans-600')}; }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { display: flex; flex-direction: column; padding: 62px 84px 50px; background: var(--hall); color: var(--on); }
.q { flex: 1; min-height: 0; display: flex; align-items: center; }
.q p { width: 100%; font: 400 var(--s, 60px)/1.2 Big, serif; letter-spacing: -0.012em; text-wrap: pretty; }
.q p.verse { line-height: 1.26; text-wrap: nowrap; }
.q p.verse span { display: block; }
.q p.verse.long { text-wrap: wrap; }
.q p.verse.long span { padding-left: 1em; text-indent: -1em; }
/* prose: each paragraph a block, a little apart, its opening quotation mark hung in the margin */
.q p.prose span { display: block; }
.q p.prose span + span { margin-top: 0.28em; }
.q p.prose span.hang { text-indent: -0.43em; }
mark { background: none; color: inherit; text-decoration: underline; text-decoration-color: var(--onsoft); text-decoration-thickness: 0.045em; text-underline-offset: 0.13em; }
i { font-family: Italic; }
.foot { display: flex; justify-content: space-between; align-items: baseline; gap: 48px; padding-top: 26px; }
.credit { min-width: 0; font: 600 21px/1.3 Sans, sans-serif; letter-spacing: 0.2em; text-transform: uppercase; color: var(--onsoft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.credit cite { font-style: normal; }
.credit span { margin: 0 0.5em; opacity: 0.7; }
.nicety { flex: none; font: italic 400 46px/1 Italic, serif; }
/* a Book */
body.book { flex-direction: row; align-items: center; gap: 76px; padding: 0 84px 0 108px; }
.cover { flex: none; height: 500px; aspect-ratio: 4 / 5; border-radius: 4px 8px 8px 4px; box-shadow: 3px 3px 0 rgb(255 255 255 / 0.5), 6px 6px 0 rgb(0 0 0 / 0.12), 0 34px 50px -18px rgb(0 0 0 / 0.5); }
.about { flex: 1; min-width: 0; align-self: stretch; display: flex; flex-direction: column; justify-content: center; padding: 62px 0 50px; }
.about .mid { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.about h1 { font: 400 var(--s, 80px)/1.04 Big, serif; letter-spacing: -0.015em; text-wrap: balance; }
.about .by { margin-top: 22px; font: 600 23px/1.3 Sans, sans-serif; letter-spacing: 0.22em; text-transform: uppercase; }
.about .by i { margin-right: 0.35em; font: italic 400 30px/1 Italic, serif; letter-spacing: 0; text-transform: none; color: var(--onsoft); }
.about .counts { margin-top: 12px; font: 600 19px/1.3 Sans, sans-serif; letter-spacing: 0.2em; text-transform: uppercase; color: var(--onsoft); }
.about .nicety { align-self: flex-end; }
</style><body><script>
// the largest size at which it fits; false where none does
const fits = (el, box, from, least) => {
  for (let s = from; s >= least; s -= 2) {
    document.body.style.setProperty('--s', s + 'px')
    if (el.scrollHeight <= box.clientHeight + 1 && el.scrollWidth <= box.clientWidth + 1) return true
  }
  return false
}
window.set = async (p) => {
  const b = document.body
  b.style.setProperty('--hall', p.hall); b.style.setProperty('--on', p.on); b.style.setProperty('--onsoft', p.onsoft)
  if (p.kind === 'book') {
    b.className = 'book'
    b.innerHTML = '<img class="cover" src="' + p.src + '"><div class="about"><div class="mid"><h1>' + p.title + '</h1><p class="by"><i>by</i>' + p.writer + '</p><p class="counts">' + p.counts + '</p></div><p class="nicety">nicety.</p></div>'
    await b.querySelector('img').decode()
    if (!fits(b.querySelector('.mid'), b.querySelector('.mid'), 92, 36)) throw new Error('No room for ' + p.title)
  } else {
    b.className = ''
    b.innerHTML = '<div class="q"><p class="' + (p.verse ? 'verse' : 'prose') + '">' + p.html.split('<br>').map((l) => '<span' + (!p.verse && /^[“‘]/.test(l) ? ' class="hang"' : '') + '>' + l + '</span>').join('') + '</p></div><div class="foot"><p class="credit">' + p.writer + '<span>·</span><cite>' + p.work + '</cite></p><p class="nicety">nicety.</p></div>'
    const q = b.querySelector('.q p'), box = b.querySelector('.q')
    // verse keeps each line a line while that leaves it large enough to read; a longer line turns, hung
    if (!(p.verse ? fits(q, box, 104, 50) || (q.classList.add('long'), fits(q, box, 70, 34)) : fits(q, box, 112, 34))) throw new Error('No room for ' + p.file)
  }
  await document.fonts.ready
  return parseInt(b.style.getPropertyValue('--s'))
}
</script>`

// ---- what is wanted, and what is already there
execFileSync(process.execPath, [join(HERE, 'build.mjs')], { stdio: 'inherit' })
const wanted = JSON.parse(await readFile(join(HERE, '.posters.json'), 'utf8'))
const lock = existsSync(LOCK) && !process.argv.includes('--all') ? JSON.parse(await readFile(LOCK, 'utf8')) : {}
const mark = (p) => createHash('sha256').update(TEMPLATE).update(JSON.stringify(p)).digest('hex').slice(0, 12)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) // for trying a few: --only=hamlet
const todo = wanted.filter((p) => (lock[p.file] !== mark(p) || !existsSync(join(OUT, p.file))) && (!only || p.file.includes(only)))
const keep = new Set(wanted.map((p) => p.file))
const have = existsSync(OUT) ? (await readdir(OUT, { recursive: true })).filter((f) => /\.(png|jpg)$/.test(f)) : []
for (const f of have) if (!keep.has(f)) await rm(join(OUT, f))
console.log(`Posters: ${todo.length} to make of ${wanted.length}; ${have.filter((f) => !keep.has(f)).length} taken away.`)

if (todo.length) {
  // ---- Chrome, spoken to over its own debugging socket
  const profile = await mkdtemp(join(tmpdir(), 'nicety-posters-'))
  const page = join(profile, 'poster.html')
  await writeFile(page, TEMPLATE)
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--force-device-scale-factor=1', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  try {
    const ws = await new Promise((ok, no) => {
      let heard = ''
      chrome.stderr.on('data', (d) => { heard += d; const m = heard.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(new WebSocket(m[1])) })
      chrome.on('exit', () => no(new Error('Chrome did not start: ' + heard)))
    })
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
    let n = 0
    const waiting = new Map()
    ws.onmessage = (e) => { const m = JSON.parse(e.data); const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result) }
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params, sessionId })) })
    const say = async (session, expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, session)
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    }
    let done = 0
    const queue = [...todo]
    await Promise.all(Array.from({ length: TABS }, async () => {
      const { targetId } = await send('Target.createTarget', { url: pathToFileURL(page).href })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false }, sessionId)
      for (let i = 0; i < 100 && !(await say(sessionId, 'typeof window.set === "function" && Promise.all(["400 60px Big", "italic 400 46px Italic", "600 21px Sans"].map((f) => document.fonts.load(f))).then((l) => l.every((x) => x.length))')); i++) await new Promise((r) => setTimeout(r, 50))
      for (let p; (p = queue.shift());) {
        const spec = p.kind === 'book' ? { ...p, src: pathToFileURL(join(PUBLIC, 'img/covers', `${p.cover}.jpg`)).href } : p
        await say(sessionId, `set(${JSON.stringify(spec)})`)
        const shot = Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64')
        const file = join(OUT, p.file)
        await mkdir(dirname(file), { recursive: true })
        // Words on one colour need few colours; a cover's painting needs them all.
        await (p.kind === 'book' ? sharp(shot).jpeg({ quality: 80, mozjpeg: true }) : sharp(shot).png({ palette: true, colours: 8, dither: 0, effort: 10, compressionLevel: 9 })).toFile(file)
        lock[p.file] = mark(p)
        if (++done % 250 === 0) console.log(`  ${done}`)
      }
    }))
  } finally {
    chrome.kill()
    await rm(profile, { recursive: true, force: true }).catch(() => {})
  }
}
for (const f of Object.keys(lock)) if (!keep.has(f)) delete lock[f]
await writeFile(LOCK, JSON.stringify(Object.fromEntries(Object.entries(lock).sort()), null, 0))
// once more, so the pages name the posters now there
execFileSync(process.execPath, [join(HERE, 'build.mjs')], { stdio: 'inherit' })
