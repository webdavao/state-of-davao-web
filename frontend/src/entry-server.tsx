import {
  createRequestHandler,
  defaultRenderHandler,
} from '@tanstack/react-router/ssr/server'

import { createRandomOptionSeed, setOptionOrderSeed } from '@/components/survey/fields/option-order'
import { extractDocumentAssets } from '@/lib/document-assets.server'
import { createAppRouter } from './router'

export default async function fetch(request: Request, context: { template: string }) {
  const assets = extractDocumentAssets(context.template)
  const optionSeed = createRandomOptionSeed()
  setOptionOrderSeed(optionSeed)

  return createRequestHandler({
    request,
    createRouter: () => createAppRouter({ assets, isServer: true, optionSeed }),
  })(defaultRenderHandler)
}
