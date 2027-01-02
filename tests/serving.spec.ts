import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { BACKEND_URL, EDITION, REPO, SERVER_BIN, WORK_BACKEND } from './lib/backend'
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

test('GET / does not fetch /api/survey/schema/2026 and hydrates live /2026 routes cleanly', async ({ page }) => {
  const schemaRequests: string[] = []
  const badRequests: string[] = []
  const issues: string[] = []

  page.on('request', (req) => {
    if (req.url().includes(`/api/survey/schema/${EDITION}`)) schemaRequests.push(req.url())
  })
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes(`/api/results/${EDITION}`)) {
      badRequests.push(`${res.status()} ${res.url()}`)
    }
  })
  page.on('pageerror', (e) => issues.push(`pageerror: ${e}`))
  page.on('console', (m) => {
    const text = m.text()
    // /api/results/2026 returns 404 before publication; ignore that expected fetch.
    if (m.type() === 'error' && !/status of 404/.test(text)) issues.push(`console.error: ${text}`)
    else if (/hydration|did not match|mismatch/i.test(text)) {
      issues.push(`console.${m.type()}: ${text}`)
    }
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'What it asks about' })).toBeVisible()
  expect(schemaRequests).toEqual([])

  await page.goto(`/${EDITION}`)
  await expect(page.getByRole('heading', { name: `The ${EDITION} report is not published yet` })).toBeVisible()

  await page.goto(`/${EDITION}/data`)
  await expect(page.getByRole('heading', { name: `The ${EDITION} report is not published yet` })).toBeVisible()

  expect(badRequests).toEqual([])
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

test('freezes edition 2026 into reports/2026/site and hydrates frozen editions with zero 404s', async ({
  browser,
}) => {
  const root = mkdtempSync(join(tmpdir(), 'sodw-frozen-e2e-'))
  const port = 8491
  const origin = `http://127.0.0.1:${port}`
  const reportDir = join(root, 'reports')
  const pub = join(root, 'public-export')
  const public2027 = join(root, 'public-2027')
  const pbData = join(root, 'pb_data')
  let proc: ReturnType<typeof spawn> | null = null

  try {
    mkdirSync(pub, { recursive: true })
    mkdirSync(pbData, { recursive: true })

    writeFileSync(
      join(pub, 'aggregates.csv'),
      [
        'question,row,value,count,suppressed,asked,not_asked,cohort,level',
        'primary_role,,fullstack,18,false,48,0,,collected',
        'primary_role,,frontend,11,false,48,0,,collected',
        'primary_role,,student,8,false,48,0,,collected',
        'primary_role,,backend,6,false,48,0,,collected',
        'primary_role,,design,5,false,48,0,,collected',
        'frameworks,,react,31,false,46,0,,collected',
        'frameworks,,vue,14,false,46,0,,collected',
        'frameworks,,svelte,,true,46,0,,collected',
        'frameworks,,nuxt,,true,46,0,,collected',
        '',
      ].join('\n'),
    )
    writeFileSync(
      join(pub, 'codebook.json'),
      JSON.stringify({
        questions: {
          primary_role: {
            title: 'Primary role in web work',
            type: 'single_choice',
            options: {
              fullstack: 'Full-stack developer',
              frontend: 'Frontend developer',
              student: 'Student',
              backend: 'Backend developer',
              design: 'Designer',
            },
          },
          frameworks: {
            title: 'Web frameworks shipped',
            type: 'multi_choice',
            options: { react: 'React', vue: 'Vue', svelte: 'Svelte', nuxt: 'Nuxt' },
          },
        },
      }),
    )
    writeFileSync(join(pub, 'disclosure.md'), '# Disclosure\n\nMinimum group size k = 5.\n')
    writeFileSync(join(pub, 'README.md'), '# Dataset\n\nAggregate only.\n')
    writeFileSync(
      join(pub, 'export-meta.json'),
      JSON.stringify({ edition: EDITION, k: 5, verifiedResponses: 48, excludedCount: 0, seed: 42 }),
    )
    writeFileSync(join(root, 'methodology.md'), '# Methodology\n\nOpt-in community survey.\n')
    writeFileSync(
      join(root, 'editorial.json'),
      JSON.stringify({
        edition: EDITION,
        title: `State of Davao Web ${EDITION}`,
        subtitle: 'Frozen snapshot verification report.',
        publishedAt: '2027-01-20',
        fieldworkLabel: 'August 2026 to January 2027',
        fieldworkStart: '2026-08-15',
        fieldworkEnd: '2027-01-15',
        optInCaveat: 'Participant observations from an opt-in survey.',
        takeaways: [
          {
            id: 't1',
            finding: 'Full-stack led.',
            basis: '18 of 48 asked.',
            action: 'Host cross-stack talks.',
            sectionId: 'primary-role',
          },
        ],
        commitments: [{ title: 'Mentorship pilot', timeline: 'Q2 2027', detail: 'Pair mentors with learners.' }],
        chapters: [
          {
            id: 'who-answered',
            title: 'Who answered',
            lead: 'Roles and frameworks.',
            sections: [
              { id: 'primary-role', questionKey: 'primary_role', title: 'Primary role in web work', summary: 'Roles reported.' },
              { id: 'frameworks', questionKey: 'frameworks', title: 'Web frameworks shipped', summary: 'Frameworks reported.' },
            ],
          },
        ],
        citations: [{ question: 'primary_role', value: 'fullstack', expectedCount: 18, expectedAsked: 48 }],
        methodologySummary: ['Opt-in recruitment.'],
        disclosureSummary: ['k = 5 suppression.'],
        limitations: ['Small sample.'],
      }),
    )

    const releaseDir = join(reportDir, EDITION, 'data', 'v1')
    execFileSync(
      'node',
      [
        join(REPO, 'tools', 'release.mjs'),
        '--public', pub,
        '--editorial', join(root, 'editorial.json'),
        '--methodology', join(root, 'methodology.md'),
        '--out', releaseDir,
        '--version', 'v1',
      ],
      { stdio: 'pipe' },
    )
    execFileSync('node', [join(REPO, 'tools', 'release.mjs'), '--verify', releaseDir], {
      stdio: 'pipe',
    })
    execFileSync(
      SERVER_BIN,
      [
        'prerender',
        '--edition', EDITION,
        '--reports-dir', reportDir,
        '--public-dir', join(REPO, 'frontend', 'dist'),
        '--schema-dir', join(WORK_BACKEND, 'schema'),
        '--origin', origin,
      ],
      { stdio: 'pipe' },
    )

    // Also add a non-live frozen 2025 edition to verify /editions uses plain <a href> links
    // and Go serves /{year}, /{year}/data, and /{year}/_assets/* directly.
    const frozen2025 = join(reportDir, '2025')
    mkdirSync(join(frozen2025, 'data', 'v1'), { recursive: true })
    mkdirSync(join(frozen2025, 'site', 'data'), { recursive: true })
    mkdirSync(join(frozen2025, 'site', '_assets'), { recursive: true })
    writeFileSync(
      join(frozen2025, 'data', 'v1', 'manifest.json'),
      JSON.stringify({
        edition: '2025',
        version: 'v1',
        title: 'State of Davao Web 2025',
        publishedAt: '2026-01-20',
        fieldworkLabel: '2025 archive',
        verifiedResponses: 40,
        recordLevelPublished: false,
        kThreshold: 5,
        license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
        files: [],
        changelog: [],
      }),
    )
    writeFileSync(join(frozen2025, 'data', 'v1', 'report.json'), JSON.stringify({ edition: '2025', version: 'v1' }))
    writeFileSync(
      join(frozen2025, 'site', 'index.html'),
      '<!doctype html><html><head><link rel="stylesheet" href="/2025/_assets/style.css"></head><body><h1>Frozen 2025 Archive</h1></body></html>',
    )
    writeFileSync(
      join(frozen2025, 'site', 'data', 'index.html'),
      '<!doctype html><html><head><link rel="stylesheet" href="/2025/_assets/style.css"></head><body><h1>Frozen 2025 Data</h1></body></html>',
    )
    writeFileSync(join(frozen2025, 'site', '_assets', 'style.css'), 'body { color: #16321d; }\n')

    // Simulate a future 2027 frontend build: 2026 is not in liveEditions and root
    // /assets + /brand files are gone.
    cpSync(join(REPO, 'frontend', 'dist'), public2027, { recursive: true })
    writeFileSync(
      join(public2027, 'client', 'frontend-manifest.json'),
      JSON.stringify({ liveEditions: ['2027'] }),
    )
    rmSync(join(public2027, 'client', 'assets'), { recursive: true, force: true })
    rmSync(join(public2027, 'client', 'brand'), { recursive: true, force: true })
    rmSync(join(public2027, 'client', 'manifest.webmanifest'), { force: true })
    rmSync(join(public2027, 'client', 'favicon.ico'), { force: true })
    rmSync(join(public2027, 'client', 'apple-touch-icon.png'), { force: true })

    proc = spawn(
      SERVER_BIN,
      [
        'serve',
        `--http=127.0.0.1:${port}`,
        `--dir=${pbData}`,
        `--migrations-dir=${join(WORK_BACKEND, 'pb_migrations')}`,
        `--schema-dir=${join(WORK_BACKEND, 'schema')}`,
        `--reports-dir=${reportDir}`,
        `--public-dir=${public2027}`,
        `--origin=${origin}`,
        '--fallback-to-shell=false',
      ],
      { stdio: 'pipe' },
    )

    const deadline = Date.now() + 10_000
    let ready = false
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`${origin}/api/health`)
        if (res.ok) {
          ready = true
          break
        }
      } catch {
        // Keep waiting until server accepts connections.
      }
      await new Promise((r) => setTimeout(r, 150))
    }
    expect(ready).toBe(true)

    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    try {
      const page = await context.newPage()
      const badReqs: string[] = []
      const consoleErrs: string[] = []
      const pageErrs: string[] = []

      page.on('response', (res) => {
        if (res.status() >= 400) badReqs.push(`${res.status()} ${res.url()}`)
      })
      page.on('console', (m) => {
        if (m.type() === 'error' || /hydration|did not match|mismatch/i.test(m.text())) {
          consoleErrs.push(`[${m.type()}] ${m.text()}`)
        }
      })
      page.on('pageerror', (e) => pageErrs.push(String(e)))

      await page.goto(`${origin}/${EDITION}`, { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { name: `State of Davao Web ${EDITION}` })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Primary role in web work' })).toBeVisible()

      // Theme toggle (system -> light -> dark)
      const themeBtn = page.getByRole('button', { name: /Theme:/i }).first()
      await themeBtn.click()
      await themeBtn.click()
      await expect(page.locator('html')).toHaveClass(/\bdark\b/)

      // Chart/table toggle
      await page.getByRole('button', { name: 'Table' }).first().click()
      await expect(page.locator('table').first()).toBeVisible()

      // Copy citation
      await page.getByRole('button', { name: /Copy citation/i }).first().click()
      await expect(page.locator('[aria-live="polite"]').first()).toContainText('Copied citation')

      await page.goto(`${origin}/${EDITION}/data`, { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { name: `State of Davao Web ${EDITION} — Open Data` })).toBeVisible()

      expect(badReqs).toEqual([])
      expect(consoleErrs).toEqual([])
      expect(pageErrs).toEqual([])

      // Verify frozen non-live 2025 edition HTML and asset serving.
      const res2025 = await fetch(`${origin}/2025`)
      expect(res2025.status).toBe(200)
      expect(await res2025.text()).toContain('Frozen 2025 Archive')

      const res2025Data = await fetch(`${origin}/2025/data`)
      expect(res2025Data.status).toBe(200)
      expect(await res2025Data.text()).toContain('Frozen 2025 Data')

      const res2025Css = await fetch(`${origin}/2025/_assets/style.css`)
      expect(res2025Css.status).toBe(200)
      expect(await res2025Css.text()).toContain('#16321d')

      const missingAsset = await fetch(`${origin}/2025/_assets/missing.css`)
      expect(missingAsset.status).toBe(404)

      // Verify /editions renders plain full-page <a> links for the non-live 2025 edition.
      const editionsRes = await fetch(`${origin}/editions`)
      expect(editionsRes.status).toBe(200)
      const editionsHtml = await editionsRes.text()
      expect(editionsHtml).toContain('href="/2025"')
      expect(editionsHtml).toContain('href="/2025/data"')
    } finally {
      await context.close()
    }
  } finally {
    proc?.kill('SIGTERM')
    rmSync(root, { recursive: true, force: true })
  }
})
