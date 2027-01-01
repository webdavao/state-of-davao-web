import type { TemplateAssets } from '@nedpals/pbssr/server'

export interface FontPreloadAsset {
  href: string
  type?: string
  crossOrigin?: '' | 'anonymous' | 'use-credentials'
}

export interface DocumentAssets {
  template: TemplateAssets
  fontPreloads: FontPreloadAsset[]
}

export function emptyDocumentAssets(): DocumentAssets {
  return {
    template: {
      scripts: [],
      stylesheets: [],
      modulePreloads: [],
      inlineScripts: [],
      headAssets: [],
      bodyAssets: [],
    },
    fontPreloads: [],
  }
}
