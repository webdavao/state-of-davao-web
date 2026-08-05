import { Outlet, createRootRoute } from '@tanstack/react-router'

import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { SurveyChromeProvider } from '@/lib/survey-chrome'

export const Route = createRootRoute({
  component: RootLayout,
})

/** Sets no page width — the landing page and the form want different ones. */
function RootLayout() {
  return (
    <SurveyChromeProvider>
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
    </SurveyChromeProvider>
  )
}
