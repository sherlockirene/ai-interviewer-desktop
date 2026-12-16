import type { StorybookConfig } from '@storybook/react-vite';
import baseConfig from '../.storybook/main';

const config: StorybookConfig = {
  ...baseConfig,
  stories: [
    '../src/renderer/videoStories/**/*.stories.@(js|jsx|mjs|ts|tsx|mdx)',
  ],
};

export default config;
