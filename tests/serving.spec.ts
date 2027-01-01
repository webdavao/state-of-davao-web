import { expect, test } from '@playwright/test'

import { BACKEND_URL, EDITION } from './lib/backend'
import { fetchSchema } from './lib/survey'

// Straight at the compiled Go/PBSSR binary serving the API, embedded client
// assets, and server-rendered documents from one origin.

test('an unknown page is a 404, not another copy of the landing page', async () => {
  const res = await fetch(`${BACKEND_URL}/definitely-not-a-page`)
  expect(res.status).toBe(404)
  const html = await res.text()
  expect(html).toContain('There is nothing at this address')
  expect(html).not.toContain('rel="canonical"')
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

test('GET / returns full SSR HTML with metadata and no loading skeleton', async () => {
  const res = await fetch(`${BACKEND_URL}/`)
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('text/html')

  const html = await res.text()
  expect(html).toContain('What it asks about')
  expect(html).toMatch(/<title>State of Davao Web 2026<\/title>/)
  expect(html).toContain('rel="canonical" href="https://state.webdavao.org/"')
  expect(html).toContain('property="og:title"')
  expect(html).toContain('property="og:url" content="https://state.webdavao.org/"')
  expect(html).toContain('property="og:image"')
  expect(html).toContain('property="og:description"')
  expect(html).not.toContain('aria-label="Loading the survey"')
  expect(html).not.toContain('aria-busy="true"')
})

test('GET /survey returns full SSR HTML with survey metadata and canonical URL', async () => {
  const res = await fetch(`${BACKEND_URL}/survey`)
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('text/html')

  const html = await res.text()
  expect(html).toContain('Privacy and consent')
  expect(html).toMatch(/<title>Take the Survey — State of Davao Web 2026<\/title>/)
  expect(html).toContain('rel="canonical" href="https://state.webdavao.org/survey"')
  expect(html).not.toContain('aria-label="Loading the survey"')
  expect(html).not.toContain('aria-busy="true"')
})

test('private server bundle paths are never served', async () => {
  for (const path of ['/server/ssr/pbssr-manifest.json', '/server/ssr/entry-server.cjs']) {
    const res = await fetch(`${BACKEND_URL}${path}`)
    expect(res.status, path).toBe(404)
  }
})

test('results archive and pre-publication edition pages render cleanly', async () => {
  const editionsRes = await fetch(`${BACKEND_URL}/editions`)
  expect(editionsRes.status).toBe(200)
  expect(editionsRes.headers.get('content-type')).toContain('text/html')
  expect(editionsRes.headers.get('cache-control')).toContain('public')
  const editionsHtml = await editionsRes.text()
  expect(editionsHtml).toContain('Survey Editions')
  expect(editionsHtml).toContain('State of Davao Web 2026')

  for (const path of [`/${EDITION}`, `/${EDITION}/data`]) {
    const res = await fetch(`${BACKEND_URL}${path}`)
    expect(res.status, path).toBe(200)
    expect(res.headers.get('content-type'), path).toContain('text/html')
    expect(res.headers.get('cache-control'), path).toContain('public')
    const html = (await res.text()).replace(/<!--.*?-->/g, '')
    expect(html, path).toContain(`The ${EDITION} report is not published yet`)
  }

  const missing = await fetch(`${BACKEND_URL}/does-not-exist`)
  expect(missing.status).toBe(404)
  expect(missing.headers.get('cache-control') ?? '').not.toContain('public')
})

test('results discovery endpoints return expected status and content types', async () => {
  const editionsApi = await fetch(`${BACKEND_URL}/api/results/editions`)
  expect(editionsApi.status).toBe(200)
  expect(editionsApi.headers.get('content-type')).toContain('application/json')
  const editionsJson = await editionsApi.json()
  expect(Array.isArray(editionsJson.editions)).toBe(true)

  const llms = await fetch(`${BACKEND_URL}/llms.txt`)
  expect(llms.status).toBe(200)
  expect(llms.headers.get('content-type')).toContain('text/plain')
  expect(await llms.text()).toContain('State of Davao Web')

  const sitemap = await fetch(`${BACKEND_URL}/sitemap.xml`)
  expect(sitemap.status).toBe(200)
  expect(sitemap.headers.get('content-type')).toContain('application/xml')
  const sitemapXml = await sitemap.text()
  expect(sitemapXml).toContain(`<loc>${BACKEND_URL}/</loc>`)
  expect(sitemapXml).toContain(`<loc>${BACKEND_URL}/editions</loc>`)
})

test('hydrates / and /survey cleanly with dark theme and existing draft', async ({ page }) => {
  const schema = await fetchSchema()
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(`pageerror: ${e}`))
  page.on('console', (m) => {
    const text = m.text()
    if (m.type() === 'error') issues.push(`console.error: ${text}`)
    else if (/hydration|did not match|mismatch/i.test(text)) {
      issues.push(`console.${m.type()}: ${text}`)
    }
  })

  await page.addInitScript(
    ({ edition, version }) => {
      localStorage.setItem('sod:theme', 'dark')
      localStorage.setItem(
        `sod:draft:${edition}`,
        JSON.stringify({
          version,
          step: 1,
          answers: { consent: true },
          savedAt: Date.now(),
        }),
      )
    },
    { edition: EDITION, version: schema.version },
  )

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'What it asks about' })).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  await page.goto('/survey')
  await expect(page.getByRole('heading', { name: 'Pick up where you left off?' })).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  expect(issues).toEqual([])
})

test('renders readable content on / and /survey with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()

    await page.goto(`${BACKEND_URL}/`)
    await expect(page.getByRole('heading', { name: 'What it asks about' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Before you start' })).toBeVisible()

    await page.goto(`${BACKEND_URL}/survey`)
    await expect(page.getByRole('heading', { name: 'Privacy and consent' })).toBeVisible()
    await expect(page.locator('#q-consent')).toBeVisible()
  } finally {
    await context.close()
  }
})
