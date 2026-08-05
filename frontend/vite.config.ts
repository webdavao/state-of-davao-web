import path from 'node:path'

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  test: {
    // Pure units only. Anything that needs a running server lives in tests/
    // under Playwright, so this stays fast enough to keep in watch mode.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  server: {
    // The PocketBase backend. Proxied in dev so the app talks to a same-origin
    // /api and needs no CORS setup. Overridable so the test harness can point
    // at a backend it started on its own port.
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8090',
        changeOrigin: true,
      },
    },
  },
})
