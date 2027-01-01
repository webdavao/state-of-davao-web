import { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'

import {
  createRandomOptionSeed,
  setOptionOrderSeed,
} from '@/components/survey/fields/option-order'
import { emptyDocumentAssets, type DocumentAssets } from '@/lib/document-assets'
import { routeTree } from './routeTree.gen'
import type { RouterContext, RouterRuntime } from './routes/__root'

interface RouterBootstrap {
  assets: DocumentAssets
  optionSeed: number
}

export interface CreateAppRouterOptions {
  assets?: DocumentAssets
  isServer?: boolean
  optionSeed?: number
}

export function createAppRouter(options: CreateAppRouterOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: options.isServer ? false : 1,
      },
    },
  })

  const optionSeed =
    typeof options.optionSeed === 'number' ? options.optionSeed >>> 0 : createRandomOptionSeed()
  if (options.isServer || typeof options.optionSeed === 'number') {
    setOptionOrderSeed(optionSeed)
  }

  const runtime: RouterRuntime = {
    assets: options.assets ?? emptyDocumentAssets(),
    optionSeed,
  }

  const context: RouterContext = {
    queryClient,
    runtime,
  }

  const router = createRouter({
    routeTree,
    isServer: options.isServer,
    context,
    dehydrate: (): RouterBootstrap => ({
      assets: runtime.assets,
      optionSeed: runtime.optionSeed,
    }),
    hydrate: (data: RouterBootstrap) => {
      runtime.assets = data.assets
      runtime.optionSeed = data.optionSeed
      setOptionOrderSeed(data.optionSeed)
    },
  })

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
    dehydrateOptions: {
      shouldDehydrateQuery: (query) =>
        query.state.status === 'success' &&
        (query.queryKey[0] === 'survey' || query.queryKey[0] === 'results'),
    },
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
