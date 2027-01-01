import { extractTemplateAssets } from '@nedpals/pbssr/server'

import type { DocumentAssets, FontPreloadAsset } from './document-assets'
import { THEME_STORAGE_KEY } from './theme'

function readAttr(tag: string, name: string): string | undefined {
  const match = tag.match(
    new RegExp(`\\b${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+)))?`, 'i'),
  )
  if (!match) return undefined
  return match[1] ?? match[2] ?? match[3] ?? ''
}

function extractFontPreloads(template: string): FontPreloadAsset[] {
  const seen = new Set<string>()
  const out: FontPreloadAsset[] = []
  const linkTags = template.match(/<link\b[^>]*>/gi) ?? []

  for (const tag of linkTags) {
    const rel = readAttr(tag, 'rel')?.toLowerCase()
    const as = readAttr(tag, 'as')?.toLowerCase()
    const href = readAttr(tag, 'href')?.trim()
    if (rel !== 'preload' || as !== 'font' || !href || seen.has(href)) continue
    seen.add(href)

    const type = readAttr(tag, 'type')?.trim()
    const rawCrossOrigin = readAttr(tag, 'crossorigin')
    const crossOrigin: FontPreloadAsset['crossOrigin'] =
      rawCrossOrigin === 'anonymous' || rawCrossOrigin === 'use-credentials' ? rawCrossOrigin : ''

    out.push({
      href,
      ...(type ? { type } : {}),
      crossOrigin,
    })
  }

  return out
}

function isThemeInitScript(content: string): boolean {
  return content.includes(THEME_STORAGE_KEY)
}

/**
 * Extracts Vite client assets and font preloads from `context.template`,
 * filtering out the fallback template's theme inline script so `SiteDocument`
 * emits it strictly once in `<head>`.
 */
export function extractDocumentAssets(template: string): DocumentAssets {
  const extracted = extractTemplateAssets(template)
  return {
    template: {
      ...extracted,
      inlineScripts: extracted.inlineScripts.filter((script) => !isThemeInitScript(script.content)),
      bodyAssets: extracted.bodyAssets.filter(
        (asset) => !('content' in asset && isThemeInitScript(asset.content)),
      ),
    },
    fontPreloads: extractFontPreloads(template),
  }
}
