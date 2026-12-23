// Draws the picture a friend's shared-key link shows in a chat (/with/): "Read with me?" over the app's hare and badger
// reading back to back (nicety/invitation-hare-and-badger.jpg, cut from the app's design/source/key-invitation), the same for
// every key, since the key is after the # and no fetcher sees it. Everything stands in the middle 630, so a chat that
// crops it square keeps it whole. Run by hand when it should change; what it writes is committed, under a new name
// each time (READ_WITH_ME in nicety/build.mjs), so chats fetch it afresh.
//
//   node nicety/invitation.mjs        writes public/nicety/img/read-with-me.jpg
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const HERE = dirname(fileURLToPath(import.meta.url))
const PUBLIC = resolve(HERE, '../public/nicety')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const OUT = join(PUBLIC, 'img/read-with-me.jpg')
const ART = join(HERE, 'invitation-hare-and-badger.jpg')

const data = async (path, type) => `data:${type};base64,${(await readFile(join(PUBLIC, path))).toString('base64')}`
const font = (name) => data(`fonts/${name}.woff2`, 'font/woff2')
const art = `data:image/jpeg;base64,${(await readFile(ART)).toString('base64')}`

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Italic; font-style: italic; src: url(${await font('Newsreader-N24-400i')}); }
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; display: flex; flex-direction: column; align-items: center; padding-top: 54px;
  background: radial-gradient(120% 90% at 50% 30%, #FBF5E8 0%, #F3EAD6 55%, #E9DCC0 100%); color: #2B2119; }
/* a brass frame, two lines */
body::before, body::after { content: ""; position: absolute; border: 2px solid #C7A86E; border-radius: 10px; pointer-events: none; }
body::before { inset: 24px; }
body::after { inset: 33px; border-width: 1px; border-color: #D8C49B; border-radius: 6px; }
h1 { font: italic 400 92px/1 Italic, serif; letter-spacing: -0.01em; }
/* the picture's own paper taken out, as the app sets it on its invitation */
.art { display: block; width: 400px; margin-top: 16px; mix-blend-mode: multiply; filter: url(#w);
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 6%, #000 94%, transparent 100%), linear-gradient(to bottom, transparent 0, #000 5%, #000 94%, transparent 100%);
  -webkit-mask-composite: source-in; }
.mark { position: absolute; left: 0; right: 0; bottom: 48px; display: flex; justify-content: center; align-items: center; gap: 18px;
  font: italic 400 36px/1 Italic, serif; color: #7B520C; }
.mark::before, .mark::after { content: ""; width: 56px; height: 1px; background: #C7A86E; }
</style><body>
<svg width="0" height="0" style="position:absolute"><filter id="w" color-interpolation-filters="sRGB"><feComponentTransfer>
<feFuncR type="linear" slope="1.06"/><feFuncG type="linear" slope="1.12"/><feFuncB type="linear" slope="1.28"/></feComponentTransfer></filter></svg>
<h1>Read with me?</h1>
<img class="art" src="${art}" alt="">
<p class="mark">nicety.</p>
</body>`

const dir = await mkdtemp(join(tmpdir(), 'nicety-invitation-'))
try {
  await writeFile(join(dir, 'page.html'), html)
  execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--force-device-scale-factor=1', `--user-data-dir=${join(dir, 'profile')}`,
    '--window-size=1200,630', `--screenshot=${join(dir, 'shot.png')}`, `file://${join(dir, 'page.html')}`], { stdio: 'ignore' })
  await sharp(join(dir, 'shot.png')).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toFile(OUT)
  console.log(`Invitation: ${OUT}`)
} finally {
  await rm(dir, { recursive: true, force: true })
}
