// Serves a Worker's built files as Cloudflare would, without watching them (there are too many folders to watch).
//   node nicety/ink/preview.mjs                          nicety.ink, from dist-nicety/, at http://localhost:8790
//   node nicety/ink/preview.mjs <wrangler config> <port>   another, such as the farm's built dist/…/wrangler.json
import { unstable_startWorker } from 'wrangler'
const [config = 'nicety/ink/wrangler.jsonc', port = '8790'] = process.argv.slice(2)
const worker = await unstable_startWorker({ config, dev: { watch: false, server: { hostname: 'localhost', port: +port } } })
await worker.ready
console.log(`Serving ${config} at ${await worker.url}`)
