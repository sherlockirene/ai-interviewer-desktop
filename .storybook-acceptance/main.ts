import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { documentParserAssets } from '../scripts/documentParserAssets.ts';

const config: StorybookConfig = {
  stories: [
    '../src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx',
    '../src/renderer/app/__storybooks__/acceptance/SettingsAcceptance.stories.tsx',
    '../src/renderer/app/__storybooks__/acceptance/InterviewAcceptance.stories.tsx',
    '../src/renderer/app/__storybooks__/acceptance/ReviewAcceptance.stories.tsx',
    '../src/renderer/app/__storybooks__/acceptance/AboutAcceptance.stories.tsx',
    '../src/renderer/app/__storybooks__/acceptance/AcceptanceOverview.mdx',
  ],
  addons: [
    '@storybook/addon-docs',
    '@storybook/addon-a11y',
    '@storybook/addon-vitest',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  async viteFinal(config_) {
    return mergeConfig(config_, {
      plugins: [tsconfigPaths(), documentParserAssets()],
      worker: { format: 'es', plugins: () => [tsconfigPaths()] },
    });
  },
};

export default config;
