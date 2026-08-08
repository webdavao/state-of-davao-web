import { expect, test } from '@playwright/test'

import { BACKEND_URL } from './lib/backend'

// Straight at PocketBase, not through Vite, whose own fallback would answer
// everything with a 200 and hide the behaviour under test. The built app is not
// in the test copy, hence assertions on status and content type, not markup.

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
