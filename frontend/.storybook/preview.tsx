import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Decorator, Preview } from '@storybook/tanstack-react'

// Tailwind and the shadcn theme variables. Without this every story renders
// unstyled.
import '../src/index.css'

/**
 * A fresh client per story, so a mutation left in an error state in one story
 * does not leak into the next.
 */
const withQueryClient: Decorator = (Story) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={client}>
      <Story />
    </QueryClientProvider>
  )
}

/**
 * `dark` has to sit on an ancestor: the theme is declared as
 * `@custom-variant dark (&:is(.dark *))`, and the variables live on `.dark`.
 */
const withTheme: Decorator = (Story, context) => {
  const theme = context.globals.theme as 'light' | 'dark'
  return (
    <div className={theme === 'dark' ? 'dark' : undefined}>
      <div className="min-h-dvh bg-background p-6 text-foreground">
        <div className="mx-auto max-w-2xl">
          <Story />
        </div>
      </div>
    </div>
  )
}

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    // The theme decorator paints the page, so Storybook's own backdrop would
    // only fight it.
    backgrounds: { disable: true },
    layout: 'fullscreen',
  },
  globalTypes: {
    theme: {
      description: 'Colour scheme',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', icon: 'sun', title: 'Light' },
          { value: 'dark', icon: 'moon', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light' },
  decorators: [withTheme, withQueryClient],
}

export default preview
