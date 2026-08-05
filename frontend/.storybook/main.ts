import type { StorybookConfig } from '@storybook/tanstack-react'

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs'],
  framework: '@storybook/tanstack-react',
  // Vite config is inherited from vite.config.ts, which is where the Tailwind
  // plugin and the @ alias come from.
  core: { disableTelemetry: true },
}

export default config
