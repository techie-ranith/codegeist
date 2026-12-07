import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => ({
  // Forge serves static resources from an opaque generated CDN origin/path, so
  // built assets must resolve relatively. Harmless on Vercel, so one config
  // serves both targets. Scoped to `build` because a relative base breaks
  // module resolution under the dev server and vitest.
  base: command === 'build' ? './' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    // Must match `resources[].tunnel.port` in ../server/manifest.yml for `forge tunnel`.
    port: 5173,
    // Fail instead of silently moving to 5174: the tunnel only ever proxies 5173,
    // and the Forge CLI crashes when that proxy finds nothing listening.
    strictPort: true,
  },
}))
