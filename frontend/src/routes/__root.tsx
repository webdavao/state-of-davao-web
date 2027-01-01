import type { ReactNode } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { DocumentBodyAssets, DocumentHeadAssets } from '@nedpals/pbssr/react'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
} from '@tanstack/react-router'
import { Compass } from 'lucide-react'

import { SiteFooter } from '@/components/site-footer'
import { Button } from '@/components/ui/button'
import type { DocumentAssets } from '@/lib/document-assets'
import { THEME_INIT_SCRIPT } from '@/lib/theme'

export interface RouterRuntime {
  assets: DocumentAssets
  optionSeed: number
}

export interface RouterContext {
  queryClient: QueryClient
  runtime: RouterRuntime
}

const DEFAULT_TITLE = 'State of Davao Web 2026'
const DEFAULT_DESCRIPTION =
  "Davao's tech talent pool is growing. An anonymous survey of what we build with, what a career here pays, and what the community needs. About 15 minutes, almost every question optional."
const SOCIAL_DESCRIPTION =
  "Davao's tech talent pool is growing. What we build with, what a career here pays, and what the community needs. Anonymous, about 15 minutes, results published openly."
const OG_IMAGE = 'https://state.webdavao.org/brand/og.png'

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { title: DEFAULT_TITLE },
      { name: 'description', content: DEFAULT_DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'State of Davao Web' },
      { property: 'og:title', content: DEFAULT_TITLE },
      { property: 'og:description', content: SOCIAL_DESCRIPTION },
      // Absolute: Facebook's crawler does not reliably resolve a relative og:image.
      { property: 'og:image', content: OG_IMAGE },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'State of Davao Web 2026, run by webDavao.' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: DEFAULT_TITLE },
      { name: 'twitter:description', content: SOCIAL_DESCRIPTION },
      { name: 'twitter:image', content: OG_IMAGE },
      { name: 'twitter:image:alt', content: 'State of Davao Web 2026, run by webDavao.' },
    ],
  }),
  shellComponent: RootShell,
  component: RootLayout,
  notFoundComponent: NotFound,
})

export function SiteDocument({
  assets,
  children,
}: {
  assets: DocumentAssets
  children?: ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#FBFFF8" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0B1710" />
        {assets.fontPreloads.map((font) => (
          <link
            key={font.href}
            rel="preload"
            as="font"
            type={font.type}
            href={font.href}
            crossOrigin={font.crossOrigin ?? ''}
          />
        ))}
        <DocumentHeadAssets assets={assets.template} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        <div id="root">{children}</div>
        <Scripts />
        <DocumentBodyAssets assets={assets.template} />
      </body>
    </html>
  )
}

function RootShell({ children }: { children: ReactNode }) {
  const { runtime } = useRouter().options.context
  return <SiteDocument assets={runtime.assets}>{children}</SiteDocument>
}

/** `pbssr` serves unknown paths with a real 404 status. */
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

// No site-wide header: the landing page's hero owns its top edge and the survey
// has its own chrome bar.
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
