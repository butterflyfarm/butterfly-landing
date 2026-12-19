// The shelf's mood prints, from the pictures gen.py made and the user chose (19 Dec 2026): a 1024-point JPEG of each
// kept in prints/, and the site's copies, the middle 860 points of each, in public/nicety/img/moods/ (a 480-point JPEG
// and AVIFs at 240 and 480). Run: node nicety/moods/build.mjs. Reads full/<id>.png where there is one, else prints/.
import sharp from 'sharp'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../public/nicety/img/moods')
mkdirSync(join(HERE, 'prints'), { recursive: true }); mkdirSync(OUT, { recursive: true })
for (const id of Object.keys(JSON.parse(readFileSync(join(HERE, 'subjects.json'), 'utf8')))) {
  const full = join(HERE, 'full', `${id}.png`), kept = join(HERE, 'prints', `${id}.jpg`)
  if (existsSync(full)) await sharp(full).resize(1024, 1024).jpeg({ quality: 88, mozjpeg: true }).toFile(kept)
  const middle = sharp(kept).extract({ left: 82, top: 82, width: 860, height: 860 })
  await middle.clone().resize(480, 480).jpeg({ quality: 80, mozjpeg: true }).toFile(join(OUT, `${id}.jpg`))
  for (const w of [240, 480]) await middle.clone().resize(w, w).avif({ quality: 55 }).toFile(join(OUT, `${id}-${w}.avif`))
  console.log(id)
}
