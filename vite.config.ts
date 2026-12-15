import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { cloudflare } from "@cloudflare/vite-plugin";

// The farm is the Vite app. Nicety's site is built apart from it (npm run ink), for nicety.ink.
export default defineConfig({
  plugins: [react(), cloudflare()],
})
