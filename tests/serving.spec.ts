import { expect, test } from '@playwright/test'

import { BACKEND_URL } from './lib/backend'

/**
 * How the backend serves the app.
 *
 * These go straight at PocketBase rather than through the Vite dev server the
 * browser suites use: `pb_hooks/spa.pb.js` is what runs in production, and Vite
 * has its own fallback that would answer everything with a 200 and hide the
 * behaviour under test.
 *
 * The built app is not in the test copy, so index.html itself is absent — hence
 * the assertions on status and content type rather than on any markup.
 */

test('an unknown page is a 404, not another copy of the landing page', async () => {
  const res = await fetch(`${BACKEND_URL}/definitely-not-a-page`)
  expect(res.status).toBe(404)
})

test('an unknown API endpoint still answers as an API', async () => {
  const res = await fetch(`${BACKEND_URL}/api/definitely-not-an-endpoint`)
  expect(res.status).toBe(404)
  // The catch-all serves pages; an /api path must not be handed HTML.
  expect(res.headers.get('content-type')).toContain('application/json')
})

test('the real API is untouched by the catch-all', async () => {
  expect((await fetch(`${BACKEND_URL}/api/health`)).status).toBe(200)
  expect((await fetch(`${BACKEND_URL}/api/survey/editions`)).status).toBe(200)
})

test('the admin UI and the API are marked noindex', async () => {
  for (const path of ['/_/', '/api/health']) {
    const res = await fetch(`${BACKEND_URL}${path}`)
    expect(res.headers.get('x-robots-tag'), path).toBe('noindex, nofollow')
  }
})
