import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { documentParserAssets } from '../scripts/documentParserAssets.ts';

const config: StorybookConfig = {
  stories: [
    '../src/**/__storybooks__/**/*.stories.@(js|jsx|mjs|ts|tsx|mdx)',
    '../src/renderer/videoStories/**/*.stories.@(js|jsx|mjs|ts|tsx|mdx)',
  ],
  addons: [
    '@chromatic-com/storybook',
    '@storybook/addon-docs',
    '@storybook/addon-onboarding',
    '@storybook/addon-a11y',
    '@storybook/addon-vitest',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  async viteFinal(config_) {
    return mergeConfig(config_, {
      worker: { format: 'es', plugins: () => [tsconfigPaths()] },
      plugins: [
        documentParserAssets(),
        tsconfigPaths(), // 自动读取 tsconfig.json 的 paths 配置
      ],
    });
  },
};
export default config;
