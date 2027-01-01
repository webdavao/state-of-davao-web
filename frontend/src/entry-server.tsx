import {
  createRequestHandler,
  defaultRenderHandler,
} from '@tanstack/react-router/ssr/server'

import { createRandomOptionSeed, setOptionOrderSeed } from '@/components/survey/fields/option-order'
import { extractDocumentAssets } from '@/lib/document-assets.server'
import { createAppRouter } from './router'

const PUBLIC_SSR_PATHS = new Set(['/', '/editions', '/editions/'])
const EDITION_REPORT_PATH_RE = /^\/[0-9]{4}(?:\/data)?\/?$/

function isPublicCacheablePath(pathname: string): boolean {
  return PUBLIC_SSR_PATHS.has(pathname) || EDITION_REPORT_PATH_RE.test(pathname)
}

export default async function fetch(request: Request, context: { template: string }) {
  const assets = extractDocumentAssets(context.template)
  const optionSeed = createRandomOptionSeed()
  setOptionOrderSeed(optionSeed)

  const url = new URL(request.url)
  const isPublicPath = isPublicCacheablePath(url.pathname)

  // pbssr/prerender.Export requires trailing slashes on exported routes, while
  // TanStack Router defaults to stripping them with a 307 redirect. Strip the
  // trailing slash before rendering public archive paths so both live SSR and
  // static export receive 200 HTML with the canonical no-trailing-slash URL.
  let handlerRequest = request
  if (
    isPublicPath &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    url.pathname.length > 1 &&
    url.pathname.endsWith('/')
  ) {
    url.pathname = url.pathname.replace(/\/+$/, '')
    handlerRequest = new Request(url.toString(), {
      method: request.method,
      headers: request.headers,
    })
  }

  const response = await createRequestHandler({
    request: handlerRequest,
    createRouter: () => createAppRouter({ assets, isServer: true, optionSeed }),
  })(defaultRenderHandler)

  const contentType = response.headers.get('content-type') ?? ''
  if (isPublicPath && response.status === 200 && contentType.includes('text/html')) {
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'public, max-age=60')
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  }

  return response
}
