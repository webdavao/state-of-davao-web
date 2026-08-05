import { Outlet, createRootRoute } from '@tanstack/react-router'

import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'

export const Route = createRootRoute({
  component: RootLayout,
})

/**
 * The shell every route sits in.
 *
 * It sets no page width: the landing page wants a wider measure than the form,
 * and a shared `max-w-3xl` here would force one of them into the wrong one. The
 * skip link is first in the tab order so a keyboard user is never made to tab
 * through the header on every step of a six-step form.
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

      <SiteHeader />

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <SiteFooter />
    </div>
  )
}
