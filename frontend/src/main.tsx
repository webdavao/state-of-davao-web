import { StrictMode } from 'react'
import { RouterProvider } from '@tanstack/react-router'
import { RouterClient } from '@tanstack/react-router/ssr/client'
import { mountReactDocument } from '@nedpals/pbssr/react'

import { initAnalytics } from './lib/analytics'
import { createAppRouter } from './router'
import './index.css'

if (location.pathname === '/index.html') history.replaceState(null, '', '/')

const router = createAppRouter()

void mountReactDocument({
  shouldHydrate: () => Boolean((window as Window & { $_TSR?: unknown }).$_TSR),
  hydrate: () => <RouterClient router={router} />,
  render: () => <RouterProvider router={router} />,
  wrap: (children) => <StrictMode>{children}</StrictMode>,
  // Fire-and-forget: events raised before it resolves are queued.
  onMounted: () => {
    void initAnalytics()
  },
})
