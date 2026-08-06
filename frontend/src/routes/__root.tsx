import { Compass } from 'lucide-react'
import { Link, Outlet, createRootRoute } from '@tanstack/react-router'

import { SiteFooter } from '@/components/site-footer'
import { Button } from '@/components/ui/button'

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
})

/**
 * Unknown paths are served with a real 404 status now, so this is a page a
 * mistyped or truncated link actually lands on rather than a theoretical state.
 */
function NotFound() {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 px-4 py-16 text-center">
      <Compass aria-hidden="true" className="size-8 text-muted-foreground" />
      <div className="grid gap-2">
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          There is nothing at this address
        </h1>
        <p className="text-sm text-muted-foreground">
          The link may have been cut short somewhere along the way. The survey is still where it was.
        </p>
      </div>
      <Button asChild className="h-11 px-5">
        <Link to="/">Go to the survey</Link>
      </Button>
    </div>
  )
}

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
