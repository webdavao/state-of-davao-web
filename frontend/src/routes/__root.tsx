import { Outlet, createRootRoute } from '@tanstack/react-router'

import { SiteFooter } from '@/components/site-footer'

export const Route = createRootRoute({
  component: RootLayout,
})

/**
 * Skip link, content, footer — and nothing else.
 *
 * There is no site-wide header: the landing page's hero owns its own top edge
 * and the survey has its own chrome bar, so a shared navbar would only be in
 * one of their ways.
 */
function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
      >
        Skip to content
      </a>

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <SiteFooter />
    </div>
  )
}
