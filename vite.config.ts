import { execFileSync } from 'node:child_process'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

import { cloudflare } from "@cloudflare/vite-plugin";

// The farm is the Vite app. Nicety's pages are written into public/nicety by nicety/build.mjs before anything is
// built or served, so they are there however the build is started; worker/index.js answers the addresses no file does.
let written = false
function nicetyPages(): Plugin {
  return {
    name: 'nicety-pages',
    config() {
      if (written) return
      written = true
      execFileSync(process.execPath, ['nicety/build.mjs'], { stdio: 'inherit' })
    },
  }
}

export default defineConfig({
  plugins: [nicetyPages(), react(), cloudflare()],
})
