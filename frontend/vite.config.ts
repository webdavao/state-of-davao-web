import path from 'node:path'

import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

/**
 * Preloads the two fonts the page actually renders in.
 *
 * They arrive through an @import in index.css, so the browser cannot discover
 * the woff2 until that stylesheet has downloaded and parsed — two round trips
 * before the first glyph. The filenames are content-hashed, so the links have
 * to be written from the bundle rather than sat in index.html.
 *
 * Latin only. The latin-ext files sit behind a unicode-range the copy never
 * reaches, and preloading a font that goes unused is a warning and wasted
 * bandwidth on the connection this is meant to help.
 */
function preloadFonts(): Plugin {
  return {
    name: 'preload-latin-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return Object.keys(ctx.bundle ?? {})
          .filter((file) => /-latin-wght-normal-[^/]+\.woff2$/.test(file))
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              href: `/${file}`,
              crossorigin: '',
            },
            injectTo: 'head-prepend' as const,
          }))
      },
    },
  }
}

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    preloadFonts(),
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
