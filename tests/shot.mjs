import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const p = await b.newPage({ viewport: { width: 1500, height: 700 } })
await p.goto('http://127.0.0.1:5391/__weights.html', { waitUntil: 'networkidle' })
await p.waitForTimeout(1200)
await p.screenshot({ path: '/tmp/claude-0/-home-user-state-of-davao-web/16b857e9-8c37-5a0b-9947-3483b8c3d88d/scratchpad/weights.png', fullPage: true })
await b.close()
