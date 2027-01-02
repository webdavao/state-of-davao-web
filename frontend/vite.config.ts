import { createRequire } from 'node:module'
import path from 'node:path'

import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { pbssr } from '@nedpals/pbssr/vite'

const require = createRequire(import.meta.url)
const fromReadableStream = createRequire(require.resolve('readable-stream'))

/**
 * The fonts arrive through an @import in index.css, so the browser cannot
 * discover the woff2 until that stylesheet has parsed. Filenames are
 * content-hashed, so the links come from the bundle rather than index.html.
 * Latin only: the latin-ext files sit behind a unicode-range the copy never
 * reaches, and preloading an unused font is a warning and wasted bandwidth.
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

// Storybook and Vitest inherit vite.config.ts; neither builds a Goja SSR bundle.
const isStorybook =
  process.env.STORYBOOK === 'true' || process.argv.some((arg) => /storybook/i.test(arg))
const isVitest = process.env.VITEST === 'true'

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    preloadFonts(),
    // Goja needs readable-stream's async generators lowered by the bundler.
    ...(isStorybook || isVitest ? [] : [pbssr({ ssr: { target: 'es2017' } })]),
  ],
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${path.resolve(import.meta.dirname, './src')}/` },
      { find: /^node:stream$/, replacement: 'readable-stream' },
      // Resolve readable-stream's npm dependencies instead of Node built-ins.
      { find: /^(?:node:)?buffer$/, replacement: fromReadableStream.resolve('buffer/') },
      { find: /^(?:node:)?events$/, replacement: fromReadableStream.resolve('events/') },
    ],
  },
  test: {
    // Pure units only; anything needing a server lives in tests/ under
    // Playwright.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  server: {
    // Proxied in dev so the app talks to a same-origin /api. Overridable so
    // the test harness can point at a backend on its own port.
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8090',
        changeOrigin: true,
      },
    },
  },
})
